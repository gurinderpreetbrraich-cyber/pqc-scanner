package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"
)

// Monitor is a private, dashboard-only subscription. Scope is never supplied by a client.
type Monitor struct {
	Scope  string    `json:"-"`
	ID     string    `json:"id"`
	Host   string    `json:"host"`
	Next   time.Time `json:"next_run"`
	State  string    `json:"state"`
	ScanID string    `json:"scan_id,omitempty"`
}

type MonitorStore interface {
	ListMonitors(context.Context) ([]Monitor, error)
	AddMonitor(context.Context, Monitor) (bool, error)
	RemoveMonitor(context.Context, string) (bool, error)
	// ClaimMonitor is for the scheduler only. Reserve one due row for an hour.
	ClaimMonitor(context.Context, time.Time) (Monitor, bool, error)
	FinishMonitor(context.Context, Monitor, time.Time) error
}

type MemoryMonitors struct {
	mu   sync.Mutex
	rows map[string]Monitor
}

func NewMemoryMonitors() *MemoryMonitors { return &MemoryMonitors{rows: map[string]Monitor{}} }
func (m *MemoryMonitors) ListMonitors(ctx context.Context) ([]Monitor, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []Monitor{}
	for _, v := range m.rows {
		if v.Scope == Workspace(ctx) {
			out = append(out, v)
		}
	}
	return out, nil
}
func (m *MemoryMonitors) AddMonitor(ctx context.Context, v Monitor) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	v.Scope = Workspace(ctx)
	if v.Scope == "" {
		return false, nil
	}
	for _, old := range m.rows {
		if old.Scope == v.Scope && old.Host == v.Host {
			return false, nil
		}
	}
	m.rows[v.ID] = v
	return true, nil
}
func (m *MemoryMonitors) RemoveMonitor(ctx context.Context, id string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if v, ok := m.rows[id]; ok && v.Scope == Workspace(ctx) {
		delete(m.rows, id)
		return true, nil
	}
	return false, nil
}
func (m *MemoryMonitors) ClaimMonitor(_ context.Context, now time.Time) (Monitor, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for id, v := range m.rows {
		if !v.Next.After(now) {
			v.Next = now.Add(time.Hour)
			v.State = "running"
			m.rows[id] = v
			return v, true, nil
		}
	}
	return Monitor{}, false, nil
}
func (m *MemoryMonitors) FinishMonitor(ctx context.Context, v Monitor, lease time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if old, ok := m.rows[v.ID]; ok && old.Scope == Workspace(ctx) && old.Next.Equal(lease) {
		v.Scope = old.Scope
		m.rows[v.ID] = v
	}
	return nil
}

func (s *Server) monitors(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	unavailable := func() { writeError(w, 503, "Private monitoring unavailable.") }
	if s.Monitors == nil || Workspace(ctx) == "" {
		unavailable()
		return
	}
	switch r.Method {
	case http.MethodPost:
		var req struct {
			Host string `json:"host"`
		}
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		d.DisallowUnknownFields()
		if d.Decode(&req) != nil {
			writeError(w, 400, "Invalid request.")
			return
		}
		host, err := ValidateHost(req.Host)
		if err != nil {
			writeError(w, 400, err.Error())
			return
		}
		if !s.allow(clientIP(r)) {
			writeError(w, 429, "Rate limit exceeded.")
			return
		}
		id, err := newID()
		if err != nil {
			unavailable()
			return
		}
		ok, err := s.Monitors.AddMonitor(ctx, Monitor{ID: id, Host: host, Next: time.Now().UTC(), State: "scheduled"})
		if err != nil {
			unavailable()
			return
		}
		if !ok {
			writeError(w, 409, "Already monitoring this domain.")
			return
		}
		w.WriteHeader(201)
	case http.MethodDelete:
		ok, err := s.Monitors.RemoveMonitor(ctx, r.PathValue("id"))
		if err != nil {
			unavailable()
			return
		}
		if !ok {
			writeError(w, 404, "Monitor not found.")
			return
		}
		w.WriteHeader(204)
	default:
		rows, err := s.Monitors.ListMonitors(ctx)
		if err != nil {
			unavailable()
			return
		}
		writeJSON(w, 200, rows)
	}
}

func (s *Server) RunDueMonitors(ctx context.Context) {
	if s.Monitors == nil {
		return
	}
	for range 100 {
		if ctx.Err() != nil {
			return
		}
		m, ok, err := s.Monitors.ClaimMonitor(ctx, time.Now().UTC())
		if err != nil {
			s.logger.Error("private monitor claim failed")
			return
		}
		if !ok {
			return
		}
		if m.Scope == "" {
			s.logger.Error("missing private monitor scope")
			return
		}
		s.runMonitor(context.WithValue(ctx, workspaceKey{}, m.Scope), m)
	}
}
func (s *Server) runMonitor(ctx context.Context, m Monitor) {
	lease := m.Next
	m.State = "retry"
	m.ScanID = ""
	defer func() {
		if err := s.Monitors.FinishMonitor(ctx, m, lease); err != nil {
			s.logger.Error("private monitor update failed")
		}
	}()
	id, err := newID()
	if err != nil {
		return
	}
	if err := s.Store.Create(ctx, &Record{ID: id, Host: m.Host, Status: StatusQueued, CreatedAt: time.Now().UTC()}); err != nil {
		return
	}
	s.run(ctx, id, m.Host, "443")
	done, ok, err := s.Store.Get(ctx, id)
	if err != nil || !ok || done.Status != StatusComplete || done.Report == nil {
		return
	}
	m.ScanID = id
	if !done.Report.Comparable() {
		return
	}
	m.State = "baseline"
	if ch := s.changeSince(ctx, done); ch != nil {
		m.State = "stable"
		if ch.Regression {
			m.State = "regression"
		}
	}
	m.Next = time.Now().UTC().Add(7 * 24 * time.Hour)
}
