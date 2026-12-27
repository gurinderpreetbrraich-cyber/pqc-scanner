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
