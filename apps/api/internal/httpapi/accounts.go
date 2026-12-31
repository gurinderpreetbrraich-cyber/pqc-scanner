package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

type Preferences struct {
	Onboarded   bool `json:"onboarded"`
	Regressions bool `json:"regressions"`
	Retries     bool `json:"retries"`
}
type Event struct {
	At       time.Time `json:"at"`
	Actor    string    `json:"actor"`
	Action   string    `json:"action"`
	Resource string    `json:"resource"`
	Status   int       `json:"status"`
}
type Accounts interface {
	Preferences(context.Context, string) (Preferences, error)
	SavePreferences(context.Context, string, Preferences) error
	AppendEvent(context.Context, Event) error
	RecentEvents(context.Context) ([]Event, error)
}
type MemoryAccounts struct {
	mu     sync.Mutex
	prefs  map[[2]string]Preferences
	events map[string][]Event
}

func NewMemoryAccounts() *MemoryAccounts {
	return &MemoryAccounts{prefs: make(map[[2]string]Preferences), events: make(map[string][]Event)}
}
func (m *MemoryAccounts) Preferences(ctx context.Context, actor string) (Preferences, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	v, ok := m.prefs[[2]string{Workspace(ctx), actor}]
	if !ok {
		v.Regressions = true
		v.Retries = true
	}
	return v, nil
}
func (m *MemoryAccounts) SavePreferences(ctx context.Context, actor string, v Preferences) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.prefs[[2]string{Workspace(ctx), actor}] = v
	return nil
}
func (m *MemoryAccounts) AppendEvent(ctx context.Context, e Event) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	k := Workspace(ctx)
	rows := append([]Event{e}, m.events[k]...)
	m.events[k] = rows[:min(100, len(rows))]
	return nil
}
func (m *MemoryAccounts) RecentEvents(ctx context.Context) ([]Event, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]Event{}, m.events[Workspace(ctx)]...), nil
}
func decodeBody(w http.ResponseWriter, r *http.Request, v any) bool {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	d.DisallowUnknownFields()
	if d.Decode(v) != nil || d.Decode(new(any)) != io.EOF {
		writeError(w, 400, "Invalid request.")
		return false
	}
	return true
}
func (s *Server) settings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := member(ctx)
	if id.Actor == "" {
		writeError(w, 401, "Sign in again.")
		return
	}
	var p Preferences
	var err error
	if r.Method == "POST" {
		var req struct {
			Onboarded   *bool `json:"onboarded"`
			Regressions *bool `json:"regressions"`
			Retries     *bool `json:"retries"`
		}
		if !decodeBody(w, r, &req) {
			return
		}
		if req.Onboarded == nil || req.Regressions == nil || req.Retries == nil {
			writeError(w, 400, "All preferences are required.")
			return
		}
		p = Preferences{*req.Onboarded, *req.Regressions, *req.Retries}
		err = s.Accounts.SavePreferences(ctx, id.Actor, p)
	} else {
		p, err = s.Accounts.Preferences(ctx, id.Actor)
	}
	if err != nil {
		writeError(w, 503, "Could not access preferences.")
		return
	}
	writeJSON(w, 200, map[string]any{"preferences": p, "billing": s.Billing, "plan": id.Plan, "ai_enabled": s.Planner != nil, "ai_entitled": !s.Billing || id.AI})
}
func (s *Server) auditLog(w http.ResponseWriter, r *http.Request) {
	rows, err := s.Accounts.RecentEvents(r.Context())
	if err != nil {
		writeError(w, 503, "Activity unavailable.")
		return
	}
	writeJSON(w, 200, map[string]any{"events": rows})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(status int) {
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

var resourceID = regexp.MustCompile("^[0-9a-fA-F-]{36}$")

// Audit only stable action names and opaque IDs. Never persist request bodies,
// URLs, tokens, hostnames, provider messages or questionnaire text.
func (s *Server) serveMember(w http.ResponseWriter, r *http.Request, next http.Handler, id Identity) {
	path := strings.TrimPrefix(r.URL.Path, "/v1/workspace/")
	admin := id.Role == "owner" || id.Role == "admin"
	read := r.Method == "GET" || r.Method == "HEAD"
	plan := strings.HasPrefix(path, "scans/") && strings.HasSuffix(path, "/plan")
	allowed := admin || (read && path != "audit") || (r.Method == "POST" && (path == "settings" || ((path == "scans" || plan) && id.Role == "analyst")))
	action := ""
	switch {
	case !allowed:
		action = "access.denied"
	case path == "settings" && !read:
		action = "preferences.updated"
	case plan && !read:
		action = "plan.requested"
	case path == "scans" && !read:
		action = "scan.requested"
	case strings.HasPrefix(path, "scans/") && read:
		action = "report.read"
	case path == "monitors" && !read:
		action = "monitor.created"
	case strings.HasPrefix(path, "monitors/") && !read:
		action = "monitor.removed"
	}
	out := &statusWriter{ResponseWriter: w, status: 200}
	if !allowed {
		writeError(out, 403, "Your role does not allow this action.")
	} else {
		next.ServeHTTP(out, r)
	}
	if action == "" {
		return
	}
	resource := r.PathValue("scanId")
	if resource == "" {
		resource = r.PathValue("id")
	}
	if !resourceID.MatchString(resource) {
		resource = ""
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 2*time.Second)
	defer cancel()
	if err := s.Accounts.AppendEvent(ctx, Event{At: time.Now().UTC(), Actor: id.Actor, Action: action, Resource: resource, Status: out.status}); err != nil {
		s.logger.Error("workspace audit write failed", "action", action)
	}
}
