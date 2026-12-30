package httpapi

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

func TestWatchLifecycleAndAlert(t *testing.T) {
	store := NewMemoryStore()
	watches := NewMemoryWatches()
	scores := []int{89, 40}
	call := 0
	srv := New(store, func(_ context.Context, host, port string) (*scan.Report, error) {
		r := &scan.Report{AssessmentVersion: 1, Host: host, Port: port, Score: scores[call], QuantumSafeKE: call == 0}
		call++
		return r, nil
	})
	srv.Watches = watches
	var mails []string
	srv.Mailer = func(to, subject, body string) error {
		mails = append(mails, subject+"|"+body)
		return nil
	}
	h := srv.Handler()

	// baseline scan
	srv.runWatch(context.Background(), &Watch{ID: "w0", Host: "example.com", Email: "a@b.com", Token: "t0"})
	// create watch -> confirmation mail, not yet confirmed
	req := httptest.NewRequest("POST", "/v1/watches", strings.NewReader(`{"host":"example.com","email":"a@b.com"}`))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != 202 {
		t.Fatalf("create watch: %d %s", rec.Code, rec.Body)
	}
	if len(mails) != 1 || !strings.Contains(mails[0], "confirm?token=") {
		t.Fatalf("no confirmation mail: %v", mails)
	}
	token := strings.Split(strings.Split(mails[0], "token=")[1], "\n")[0]

	// unconfirmed watch must not run
	srv.RunDueWatches(context.Background())
	if call != 1 {
		t.Fatalf("unconfirmed watch scanned, call=%d", call)
	}
	// confirm, then due run scans and alerts on regression
	req = httptest.NewRequest("GET", "/v1/watches/confirm?token="+token, nil)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("confirm: %d", rec.Code)
	}
	srv.RunDueWatches(context.Background())
	if call != 2 {
		t.Fatalf("confirmed watch did not scan, call=%d", call)
	}
	found := false
	for _, m := range mails {
		if strings.Contains(m, "regression") && strings.Contains(m, "unsubscribe?token=") {
			found = true
		}
	}
	if !found {
		t.Fatalf("no regression alert: %v", mails)
	}
	// not due again within a week
	srv.RunDueWatches(context.Background())
	if call != 2 {
		t.Fatalf("watch rescanned too soon, call=%d", call)
	}
	_ = json.Marshal
	_ = time.Now
}
