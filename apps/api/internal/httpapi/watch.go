package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/mail"
	"strings"
	"sync"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

// Watch is a scheduled re-scan subscription for one host+email.
type Watch struct {
	ID         string
	Host       string
	Email      string
	Token      string // confirm/unsubscribe token, never returned by API
	Confirmed  bool
	CreatedAt  time.Time
	LastScanAt *time.Time
}

// WatchStore is implemented by Postgres; memory fallback for local dev.
type WatchStore interface {
	CreateWatch(ctx context.Context, w *Watch) (bool, error)
	ConfirmWatch(ctx context.Context, token string) (bool, error)
	DeleteWatch(ctx context.Context, token string) (bool, error)
	DueWatches(ctx context.Context, before time.Time, limit int) ([]*Watch, error)
	MarkWatchScanned(ctx context.Context, id string, at time.Time) error
}

// MemoryWatches is the no-database fallback.
type MemoryWatches struct {
	mu      sync.Mutex
	byToken map[string]*Watch
}

func NewMemoryWatches() *MemoryWatches { return &MemoryWatches{byToken: map[string]*Watch{}} }

func (m *MemoryWatches) CreateWatch(_ context.Context, w *Watch) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for token, existing := range m.byToken {
		if existing.Host == w.Host && existing.Email == w.Email {
			if existing.Confirmed {
				return false, nil
			}
			delete(m.byToken, token)
		}
	}
	cp := *w
	m.byToken[w.Token] = &cp
	return true, nil
}
func (m *MemoryWatches) ConfirmWatch(_ context.Context, token string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if w, ok := m.byToken[token]; ok {
		w.Confirmed = true
		return true, nil
	}
	return false, nil
}
func (m *MemoryWatches) DeleteWatch(_ context.Context, token string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.byToken[token]; ok {
		delete(m.byToken, token)
		return true, nil
	}
	return false, nil
}
func (m *MemoryWatches) DueWatches(_ context.Context, before time.Time, limit int) ([]*Watch, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []*Watch
	for _, w := range m.byToken {
		if w.Confirmed && (w.LastScanAt == nil || w.LastScanAt.Before(before)) {
			cp := *w
			out = append(out, &cp)
			if len(out) >= limit {
				break
			}
		}
	}
	return out, nil
}
func (m *MemoryWatches) MarkWatchScanned(_ context.Context, id string, at time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, w := range m.byToken {
		if w.ID == id {
			w.LastScanAt = &at
		}
	}
	return nil
}

func newToken() (string, error) {
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

type watchRequest struct {
	Host  string `json:"host"`
	Email string `json:"email"`
}

func (s *Server) createWatch(w http.ResponseWriter, r *http.Request) {
	if s.Watches == nil {
		writeError(w, http.StatusServiceUnavailable, "watches not configured")
		return
	}
	var req watchRequest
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
	addr, err := mail.ParseAddress(strings.TrimSpace(req.Email))
	if err != nil || addr.Address != strings.TrimSpace(req.Email) {
		writeError(w, http.StatusBadRequest, "invalid email address")
		return
	}
	if !s.allow(clientIP(r)) {
		writeError(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	token, err := newToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create watch")
		return
	}
	id, err := newID()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "could not create watch")
		return
	}
	watch := &Watch{ID: id, Host: host, Email: addr.Address, Token: token, CreatedAt: time.Now().UTC()}
	if s.Mailer == nil {
		writeError(w, http.StatusServiceUnavailable, "Weekly alerts are unavailable. Try again later.")
		return
	}
	pending, err := s.Watches.CreateWatch(r.Context(), watch)
	if err != nil {
		s.logger.Error("create watch failed")
		writeError(w, http.StatusInternalServerError, "could not create watch")
		return
	}
	// Double opt-in: nothing is scanned or alerted until confirmed.
	if pending {
		err = s.Mailer(addr.Address,
			fmt.Sprintf("Confirm weekly PQC scans for %s", host),
			fmt.Sprintf("Confirm weekly post-quantum readiness scans for %s:\n\n%s/v1/watches/confirm?token=%s\n\nIf you did not request this, ignore this email. Nothing will be scanned.",
				host, s.PublicBaseURL, token))
		if err != nil {
			// Remove only the token from this attempt, even if the client disconnected.
			ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 5*time.Second)
			defer cancel()
			if _, cleanupErr := s.Watches.DeleteWatch(ctx, token); cleanupErr != nil {
				s.logger.Error("pending watch cleanup failed")
			}
			s.logger.Error("confirmation mail submission failed")
			writeError(w, http.StatusServiceUnavailable, "Could not send confirmation. Please try again.")
			return
		}
	}
	writeJSON(w, http.StatusAccepted, map[string]any{
		"status": "pending_confirmation", "host": host,
		"message": "If you are new to this list, check your inbox to confirm. Existing subscriptions stay active.",
	})
}

func (s *Server) confirmWatch(w http.ResponseWriter, r *http.Request) {
	if s.Watches == nil {
		writeError(w, http.StatusServiceUnavailable, "watches unavailable")
		return
	}
	ok, err := s.Watches.ConfirmWatch(r.Context(), r.URL.Query().Get("token"))
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "watch update unavailable")
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "confirmation link invalid or expired")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "confirmed"})
}

func (s *Server) deleteWatch(w http.ResponseWriter, r *http.Request) {
	if s.Watches == nil {
		writeError(w, http.StatusServiceUnavailable, "watches unavailable")
		return
	}
	ok, err := s.Watches.DeleteWatch(r.Context(), r.URL.Query().Get("token"))
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "watch update unavailable")
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "unsubscribe link invalid")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "unsubscribed"})
}

// RunDueWatches scans every confirmed watch due for its weekly re-scan
// and alerts on regression vs the previous complete scan.
func (s *Server) RunDueWatches(ctx context.Context) {
	if s.Watches == nil {
		return
	}
	due, err := s.Watches.DueWatches(ctx, time.Now().UTC().Add(-7*24*time.Hour), 100)
	if err != nil {
		s.logger.Error("due watches failed", "err", err)
		return
	}
	for _, watch := range due {
		s.runWatch(ctx, watch)
	}
}

func (s *Server) runWatch(ctx context.Context, watch *Watch) {
	id, err := newID()
	if err != nil {
		return
	}
	rec := &Record{ID: id, Status: StatusQueued, Host: watch.Host, CreatedAt: time.Now().UTC()}
	if err := s.Store.Create(ctx, rec); err != nil {
		s.logger.Error("watch scan create failed", "err", err)
		return
	}
	s.run(ctx, id, watch.Host, "443")

	done, ok, err := s.Store.Get(ctx, id)
	if err != nil || !ok || done.Status != StatusComplete || done.Report == nil {
		return
	}
	// Failed attempts remain due on the next scheduler tick.
	if err := s.Watches.MarkWatchScanned(ctx, watch.ID, time.Now().UTC()); err != nil {
		s.logger.Error("watch timestamp update failed")
	}
	change := s.changeSince(ctx, done)
	if change != nil && change.Regression {
		s.sendMail(watch.Email,
			fmt.Sprintf("PQC regression on %s: score %+d", watch.Host, change.ScoreDelta),
			fmt.Sprintf("Weekly scan of %s found a regression.\n\nScore: %d/100 (%+d since %s)\nQuantum-safe key exchange: %s\nVerdict: %s\n\nReport: %s/scans/%s\nUnsubscribe: %s/v1/watches/unsubscribe?token=%s",
				watch.Host, done.Report.Score, change.ScoreDelta,
				change.PreviousScannedAt.Format("2006-01-02"),
				quantumSafeLabel(done.Report), done.Report.Verdict,
				s.WebBaseURL, id, s.PublicBaseURL, watch.Token))
	}
}

func quantumSafeLabel(r *scan.Report) string {
	if r.QuantumSafeKE {
		return "supported (hybrid ML-KEM)"
	}
	return "X25519MLKEM768 not observed"
}
