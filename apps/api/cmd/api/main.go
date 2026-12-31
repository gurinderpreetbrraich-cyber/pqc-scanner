// Command api serves the PQC readiness scanner HTTP API.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
	"github.com/gurinderpreet/pqc-scanner/internal/store"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)
	if err := validateConfig(os.Getenv); err != nil {
		logger.Error("invalid configuration", "reason", err)
		os.Exit(1)
	}

	port := envOr("PORT", "8080")
	var accounts httpapi.Accounts
	var st httpapi.Store = httpapi.NewMemoryStore()
	var monitors httpapi.MonitorStore = httpapi.NewMemoryMonitors()
	var watches httpapi.WatchStore = httpapi.NewMemoryWatches()
	if dbURL := os.Getenv("DATABASE_URL"); dbURL != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		pg, err := store.New(ctx, dbURL)
		cancel()
		if err != nil {
			logger.Error("postgres unavailable")
			os.Exit(1)
		}
		defer pg.Close()
		st = pg
		accounts = pg
		watches = pg
		monitors = pg
		logger.Info("using postgres store")
	} else {
		logger.Warn("DATABASE_URL not set; using in-memory store (scans lost on restart)")
	}
	server := httpapi.New(st, func(ctx context.Context, host, p string) (*scan.Report, error) {
		return scan.Scan(ctx, host, p, scan.Options{Timeout: 10 * time.Second})
	})
	if origins := os.Getenv("ALLOWED_ORIGINS"); origins != "" {
		server.AllowedOrigins = strings.Split(origins, ",")
		server.WebBaseURL = server.AllowedOrigins[0]
	}
	issuer, key := os.Getenv("CLERK_ISSUER"), os.Getenv("CLERK_JWT_KEY")
	if issuer != "" || key != "" {
		verify, err := httpapi.ClerkVerifier(issuer, key, server.AllowedOrigins)
		if err != nil {
			logger.Error("invalid Clerk issuer or public key")
			os.Exit(1)
		}
		server.Verify = verify
	}
	if accounts != nil {
		server.Accounts = accounts
	}
	server.Billing = os.Getenv("CLERK_BILLING_ENABLED") == "true"
	if key, model := os.Getenv("LLM_API_KEY"), os.Getenv("LLM_MODEL"); key != "" && model != "" {
		server.Planner = httpapi.OpenAIPlanner(key, model)
	}
	server.Monitors = monitors
	server.Watches = watches
	if v := os.Getenv("PUBLIC_BASE_URL"); v != "" {
		server.PublicBaseURL = v
	}
	if key := os.Getenv("RESEND_API_KEY"); key != "" {
		from := envOr("MAIL_FROM", "PQC Scanner <onboarding@resend.dev>")
		server.Mailer = resendMailer(key, from)
		logger.Info("mailer configured", "provider", "resend")
	} else {
		logger.Warn("RESEND_API_KEY not set; new watch subscriptions unavailable")
	}
	// Weekly watch scheduler: check hourly. Note Render free tier sleeps
	// when idle, so checks run when the service is awake; an external
	// cron pinging /healthz keeps the schedule honest.
	go func() {
		ticker := time.NewTicker(time.Hour)
		defer ticker.Stop()
		server.RunDueMonitors(context.Background())
		server.RunDueWatches(context.Background())
		for range ticker.C {
			server.RunDueMonitors(context.Background())
			server.RunDueWatches(context.Background())
		}
	}()

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           server.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	go func() {
		logger.Info("api listening", "port", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server failed", "err", err)
			os.Exit(1)
		}
	}()
	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
	logger.Info("api stopped")
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func resendMailer(apiKey, from string) func(to, subject, body string) error {
	return func(to, subject, body string) error {
		payload, _ := json.Marshal(map[string]any{
			"from": from, "to": []string{to}, "subject": subject, "text": body,
		})
		req, err := http.NewRequest("POST", "https://api.resend.com/emails", bytes.NewReader(payload))
		if err != nil {
			return err
		}
		req.Header.Set("Authorization", "Bearer "+apiKey)
		req.Header.Set("Content-Type", "application/json")
		resp, err := (&http.Client{Timeout: 15 * time.Second}).Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 300 {
			return fmt.Errorf("resend status %d", resp.StatusCode)
		}
		return nil
	}
}
