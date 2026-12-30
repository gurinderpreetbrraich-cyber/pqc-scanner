package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

// Integration test: set TEST_DATABASE_URL to a disposable Postgres.
func TestPostgresRoundTrip(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pg, err := New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pg.Close()
	rec := &httpapi.Record{
		ID: "00000000-0000-4000-8000-000000000001", Status: httpapi.StatusQueued,
		Host: "example.com", CreatedAt: time.Now().UTC(),
	}
	if err := pg.Create(ctx, rec); err != nil {
		t.Fatal(err)
	}
	defer pg.pool.Exec(ctx, "DELETE FROM scans WHERE id=$1", rec.ID)
	err = pg.Update(ctx, rec.ID, func(r *httpapi.Record) {
		r.Status = httpapi.StatusComplete
		r.Report = &scan.Report{Host: r.Host, Score: 89, QuantumSafeKE: true}
	})
	if err != nil {
		t.Fatal(err)
	}
	got, ok, err := pg.Get(ctx, rec.ID)
	if err != nil || !ok {
		t.Fatalf("get: ok=%v err=%v", ok, err)
	}
	if got.Status != httpapi.StatusComplete || got.Report == nil || got.Report.Score != 89 {
		t.Fatalf("bad record: %+v", got)
	}
	if _, ok, _ := pg.Get(ctx, "00000000-0000-4000-8000-000000000099"); ok {
		t.Fatal("phantom record")
	}
}

func TestConfirmedWatchSurvivesDuplicate(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pg, err := New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pg.Close()
	w := &httpapi.Watch{ID: "00000000-0000-4000-8000-000000000002", Host: "example.com", Email: "test@example.com", Token: "first", CreatedAt: time.Now()}
	if ok, err := pg.CreateWatch(ctx, w); err != nil || !ok {
		t.Fatalf("create %v %v", ok, err)
	}
	defer pg.DeleteWatch(ctx, "first")
	if ok, err := pg.ConfirmWatch(ctx, w.Token); err != nil || !ok {
		t.Fatalf("confirm %v %v", ok, err)
	}
	w.Token = "replacement"
	if ok, err := pg.CreateWatch(ctx, w); err != nil || ok {
		t.Fatalf("duplicate %v %v", ok, err)
	}
	if ok, err := pg.DeleteWatch(ctx, "first"); err != nil || !ok {
		t.Fatalf("original token invalid %v %v", ok, err)
	}
}
