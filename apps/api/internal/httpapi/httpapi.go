// Package httpapi exposes the scanner over HTTP, implementing
// packages/contracts/openapi.yaml. Storage is in-memory for now; the Store
// interface is the seam where Postgres lands next.
package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

type Status string

const (
	StatusQueued   Status = "queued"
	StatusRunning  Status = "running"
	StatusComplete Status = "complete"
	StatusFailed   Status = "failed"
)

type Record struct {
	workspace string
	ID        string       `json:"scan_id"`
	Status    Status       `json:"status"`
	Host      string       `json:"host"`
	CreatedAt time.Time    `json:"created_at"`
	Report    *scan.Report `json:"report,omitempty"`
	Error     string       `json:"error,omitempty"`
}

type Store interface {
	Create(ctx context.Context, rec *Record) error
	Get(ctx context.Context, id string) (*Record, bool, error)
	Update(ctx context.Context, id string, fn func(*Record)) error
	// ListByHost returns scoped records, newest first. Empty host lists the workspace.
	ListByHost(ctx context.Context, host string, limit int) ([]*Record, error)
}

type MemoryStore struct {
	mu sync.RWMutex
	m  map[string]*Record
}

func NewMemoryStore() *MemoryStore { return &MemoryStore{m: map[string]*Record{}} }

func (s *MemoryStore) Create(ctx context.Context, rec *Record) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.m[rec.ID]; exists {
		return errors.New("scan id already exists")
	}
	cp := *rec
	cp.workspace = Workspace(ctx)
	s.m[rec.ID] = &cp
	return nil
}

func (s *MemoryStore) Get(ctx context.Context, id string) (*Record, bool, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	rec, ok := s.m[id]
	if !ok || rec.workspace != Workspace(ctx) {
		return nil, false, nil
	}
	cp := *rec
	return &cp, true, nil
}

func (s *MemoryStore) Update(ctx context.Context, id string, fn func(*Record)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.m[id]; ok && rec.workspace == Workspace(ctx) {
		fn(rec)
	}
	return nil
}

func (s *MemoryStore) ListByHost(ctx context.Context, host string, limit int) ([]*Record, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var out []*Record
	for _, rec := range s.m {
		if rec.workspace == Workspace(ctx) && (host == "" || rec.Host == host) {
			cp := *rec
			out = append(out, &cp)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

// Scanner is injectable for tests.
type Scanner func(ctx context.Context, host, port string) (*scan.Report, error)

type Server struct {
	Accounts Accounts
	Billing  bool
	Planner  Planner
	Monitors MonitorStore
	Verify   VerifySession
	Store    Store
	Watches  WatchStore
	Scan     Scanner
	// Mailer submits alerts and confirmations. Nil disables subscriptions.
	Mailer func(to, subject, body string) error
	// PublicBaseURL is this API's public origin (confirm links).
	PublicBaseURL string
	// WebBaseURL is the web app origin (report links).
	WebBaseURL     string
	AllowedOrigins []string
	// Rate limit: max scans per IP per window.
	RateLimit  int
	RateWindow time.Duration

	mu     sync.Mutex
	hits   map[string][]time.Time
	logger *slog.Logger
}

func New(store Store, scanner Scanner) *Server {
	return &Server{
		Store: store, Accounts: NewMemoryAccounts(),
		Scan:           scanner,
		AllowedOrigins: []string{"http://localhost:3000"},
		PublicBaseURL:  "http://localhost:8080",
		WebBaseURL:     "http://localhost:3000",
		RateLimit:      10,
		RateWindow:     time.Hour,
		hits:           map[string][]time.Time{},
		logger:         slog.Default(),
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.healthz)
	mux.HandleFunc("GET /readyz", s.ready)
	mux.HandleFunc("POST /v1/scans", s.createScan)
	mux.HandleFunc("GET /v1/scans/{scanId}", s.getScan)
	mux.HandleFunc("GET /v1/domains/{host}/scans", s.listDomainScans)
	mux.HandleFunc("POST /v1/watches", s.createWatch)
	mux.HandleFunc("GET /v1/watches/confirm", s.confirmWatch)
	mux.HandleFunc("GET /v1/watches/unsubscribe", s.deleteWatch)
	private := http.NewServeMux()
	private.HandleFunc("GET /v1/workspace/settings", s.settings)
	private.HandleFunc("POST /v1/workspace/settings", s.settings)
	private.HandleFunc("GET /v1/workspace/audit", s.auditLog)
	private.HandleFunc("POST /v1/workspace/scans/{scanId}/plan", s.plan)
	private.HandleFunc("GET /v1/workspace/monitors", s.monitors)
	private.HandleFunc("POST /v1/workspace/monitors", s.monitors)
	private.HandleFunc("DELETE /v1/workspace/monitors/{id}", s.monitors)
	private.HandleFunc("GET /v1/workspace/scans", func(w http.ResponseWriter, r *http.Request) { s.history(w, r, "") })
	private.HandleFunc("POST /v1/workspace/scans", s.createScan)
	private.HandleFunc("GET /v1/workspace/scans/{scanId}", s.getScan)
	private.HandleFunc("GET /v1/workspace/domains/{host}/scans", s.listDomainScans)
	mux.Handle("/v1/workspace/", s.private(private))
	return s.cors(mux)
}

func (s *Server) healthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

var hostRe = regexp.MustCompile(`^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$`)

// ValidateHost accepts a public DNS hostname only: no scheme, path, port,
// userinfo, or IP literals (the SSRF guard in scan is the second layer).
func ValidateHost(host string) (string, error) {
	host = strings.TrimSpace(strings.ToLower(host))
	if host == "" || len(host) > 253 {
		return "", errors.New("host is required and must be a domain like example.com")
	}
	if strings.ContainsAny(host, "/:@_ ") || strings.Contains(host, "..") {
		return "", errors.New("host must be a bare domain like example.com (no scheme, path, or port)")
	}
	if ip := net.ParseIP(host); ip != nil {
		return "", errors.New("IP addresses are not accepted; enter a domain name")
	}
	if !hostRe.MatchString(host) {
		return "", errors.New("host must be a valid domain like example.com")
	}
	return host, nil
}

func (s *Server) createScan(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Host string `json:"host"`
		Port string `json:"port"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	host, err := ValidateHost(req.Host)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	port := req.Port
	if port == "" {
		port = "443"
	}
	if port != "443" {
		writeError(w, http.StatusBadRequest, "only port 443 is supported")
		return
	}
	if !s.allow(clientIP(r)) {
		writeError(w, http.StatusTooManyRequests, "rate limit exceeded; try again later")
		return
	}
	id, err := newID()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create scan")
		return
	}
	rec := &Record{ID: id, Status: StatusQueued, Host: host, CreatedAt: time.Now().UTC()}
	if err := s.Store.Create(r.Context(), rec); err != nil {
		writeError(w, http.StatusInternalServerError, "could not create scan")
		return
	}
	go s.run(context.WithoutCancel(r.Context()), id, host, port)
	writeJSON(w, http.StatusAccepted, map[string]any{"scan_id": id, "status": StatusQueued})
}

func (s *Server) run(parent context.Context, id, host, port string) {
	ctx, cancel := context.WithTimeout(parent, 60*time.Second)
	defer cancel()
	if err := s.Store.Update(ctx, id, func(rec *Record) { rec.Status = StatusRunning }); err != nil {
		s.logger.Warn("mark running failed", "scan_id", id, "err", err)
	}
	report, err := s.Scan(ctx, host, port)
	if uerr := s.Store.Update(ctx, id, func(rec *Record) {
		if err != nil {
			rec.Status = StatusFailed
			rec.Error = "scan failed; the host may not accept TLS connections on port 443"
			s.logger.Warn("scan failed", "scan_id", id, "private", Workspace(ctx) != "")
			return
		}
		rec.Status = StatusComplete
		rec.Report = report
	}); uerr != nil {
		s.logger.Error("persist scan result failed", "scan_id", id, "err", uerr)
	}
}

func (s *Server) getScan(w http.ResponseWriter, r *http.Request) {
	rec, ok, err := s.Store.Get(r.Context(), r.PathValue("scanId"))
	if err != nil {
		s.logger.Error("get scan failed", "err", err)
		writeError(w, http.StatusInternalServerError, "could not load scan")
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "scan not found")
		return
	}
	switch rec.Status {
	case StatusComplete:
		if rec.Report == nil {
			writeError(w, http.StatusInternalServerError, "missing scan report")
			return
		}
		if !rec.Report.Comparable() && !rec.Report.Inconclusive {
			// Never reissue a legacy negative claim as definitive.
			legacy := *rec.Report
			legacy.Inconclusive = true
			legacy.Verdict = "Earlier measurement. Repeat this scan before drawing conclusions."
			legacy.Findings = []scan.Finding{{Severity: "info", Title: "Earlier report", Evidence: "This scan predates measurement quality checks."}}
			rec.Report = &legacy
		}
		// Contract shape: the report itself, plus status/scan_id for polling
		// and a change summary vs the previous complete scan of this host.
		writeJSON(w, http.StatusOK, struct {
			*scan.Report
			ScanID string  `json:"scan_id"`
			Status Status  `json:"status"`
			Change *Change `json:"change,omitempty"`
		}{rec.Report, rec.ID, rec.Status, s.changeSince(r.Context(), rec)})
	case StatusFailed:
		writeJSON(w, http.StatusOK, map[string]any{
			"scan_id": rec.ID, "status": rec.Status, "host": rec.Host, "error": rec.Error,
		})
	default:
		writeJSON(w, http.StatusOK, map[string]any{
			"scan_id": rec.ID, "status": rec.Status, "host": rec.Host,
		})
	}
}

// Change summarises movement vs the previous complete scan of the host.
type Change struct {
	PreviousScanID    string    `json:"previous_scan_id"`
	PreviousScannedAt time.Time `json:"previous_scanned_at"`
	ScoreDelta        int       `json:"score_delta"`
	QuantumSafeChange string    `json:"quantum_safe_change"` // gained|lost|unchanged
	Regression        bool      `json:"regression"`
}

func (s *Server) changeSince(ctx context.Context, rec *Record) *Change {
	if !rec.Report.Comparable() {
		return nil
	}
	history, err := s.Store.ListByHost(ctx, rec.Host, 50)
	if err != nil {
		s.logger.Warn("history lookup failed", "err", err)
		return nil
	}
	for _, prev := range history {
		if prev.ID == rec.ID || prev.Status != StatusComplete || !prev.Report.Comparable() {
			continue
		}
		if !prev.CreatedAt.Before(rec.CreatedAt) {
			continue
		}
		ch := &Change{
			PreviousScanID:    prev.ID,
			PreviousScannedAt: prev.CreatedAt,
			ScoreDelta:        rec.Report.Score - prev.Report.Score,
			QuantumSafeChange: "unchanged",
		}
		switch {
		case !prev.Report.QuantumSafeKE && rec.Report.QuantumSafeKE:
			ch.QuantumSafeChange = "gained"
		case prev.Report.QuantumSafeKE && !rec.Report.QuantumSafeKE:
			ch.QuantumSafeChange = "lost"
			ch.Regression = true
		}
		if ch.ScoreDelta < 0 {
			ch.Regression = true
		}
		return ch
	}
	return nil
}

type historyEntry struct {
	Host          string    `json:"host"`
	Inconclusive  bool      `json:"inconclusive,omitempty"`
	ScanID        string    `json:"scan_id"`
	Status        Status    `json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	Score         *int      `json:"score,omitempty"`
	QuantumSafeKE *bool     `json:"quantum_safe_key_exchange,omitempty"`
	Verdict       string    `json:"verdict,omitempty"`
}

func (s *Server) listDomainScans(w http.ResponseWriter, r *http.Request) {
	host, err := ValidateHost(r.PathValue("host"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	s.history(w, r, host)
}
func (s *Server) history(w http.ResponseWriter, r *http.Request, host string) {
	records, err := s.Store.ListByHost(r.Context(), host, 50)
	if err != nil {
		s.logger.Error("list history failed", "err", err)
		writeError(w, http.StatusInternalServerError, "could not load history")
		return
	}
	entries := make([]historyEntry, 0, len(records))
	for _, rec := range records {
		e := historyEntry{Host: rec.Host, ScanID: rec.ID, Status: rec.Status, CreatedAt: rec.CreatedAt}
		if rec.Report != nil && !rec.Report.Comparable() {
			e.Inconclusive = true
			e.Verdict = "Inconclusive measurement"
		} else if rec.Report != nil {
			e.Score = &rec.Report.Score
			e.QuantumSafeKE = &rec.Report.QuantumSafeKE
			e.Verdict = rec.Report.Verdict
		}
		entries = append(entries, e)
	}
	if host == "" {
		writeJSON(w, 200, map[string]any{"scans": entries})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"host": host, "scans": entries})
}

func (s *Server) allow(ip string) bool {
	if s.RateLimit <= 0 {
		return true
	}
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	cutoff := now.Add(-s.RateWindow)
	kept := s.hits[ip][:0]
	for _, t := range s.hits[ip] {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= s.RateLimit {
		s.hits[ip] = kept
		return false
	}
	s.hits[ip] = append(kept, now)
	return true
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		for _, allowed := range s.AllowedOrigins {
			if origin == allowed {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
				break
			}
		}
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Workspace")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Header.Get("Authorization") != "" && !strings.HasPrefix(r.URL.Path, "/v1/workspace/") {
			writeError(w, 400, "Use the workspace endpoint for authenticated requests.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func newID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40 // version 4
	b[8] = (b[8] & 0x3f) | 0x80 // variant
	return fmt.Sprintf("%s-%s-%s-%s-%s",
		hex.EncodeToString(b[0:4]), hex.EncodeToString(b[4:6]),
		hex.EncodeToString(b[6:8]), hex.EncodeToString(b[8:10]),
		hex.EncodeToString(b[10:16])), nil
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func (s *Server) sendMail(to, subject, body string) {
	if s.Mailer == nil {
		s.logger.Warn("mail unavailable")
		return
	}
	if err := s.Mailer(to, subject, body); err != nil {
		s.logger.Error("alert mail submission failed")
	}
}

func (s *Server) ready(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if db, ok := s.Store.(interface{ Ping(context.Context) error }); ok {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if db.Ping(ctx) != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}
