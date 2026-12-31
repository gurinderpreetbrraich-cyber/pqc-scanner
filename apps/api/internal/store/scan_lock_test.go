package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
)

// Reproduce the schema bootstrap lock sequence between
// SELECT FOR UPDATE and UPDATE. Neither transaction should be aborted.
func TestScanUpdateDuringBootstrap(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	pg, err := New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pg.Close()

	rec := &httpapi.Record{ID: "00000000-0000-4000-8000-000000000082", Host: "example.com", Status: httpapi.StatusQueued, CreatedAt: time.Now().UTC()}
	if err := pg.Create(ctx, rec); err != nil {
		t.Fatal(err)
	}
	defer pg.pool.Exec(context.Background(), "DELETE FROM scans WHERE id=$1", rec.ID)

	ddl, err := pg.pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer ddl.Release()
	pid := ddl.Conn().PgConn().PID()
	// Resolve the table before queueing DDL so polling needs no lock on scans.
	var oid uint32
	if err := ddl.QueryRow(ctx, "SELECT 'scans'::regclass::oid").Scan(&oid); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	started := false
	err = pg.Update(ctx, rec.ID, func(r *httpapi.Record) {
		started = true
		go func() {
			// Match CREATE INDEX followed by ALTER TABLE without competing
			// with other test packages for the bootstrap advisory lock.
			_, err := ddl.Exec(ctx, `LOCK TABLE scans IN SHARE MODE;
				LOCK TABLE scans IN ACCESS EXCLUSIVE MODE`)
			done <- err
		}()
		for {
			var waiting bool
			err := pg.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_locks
 WHERE pid=$1 AND relation=$2 AND NOT granted)`, pid, oid).Scan(&waiting)
			if err != nil {
				t.Error(err)
				return
			}
			if waiting {
				break
			}
			time.Sleep(5 * time.Millisecond)
		}
		r.Status = httpapi.StatusRunning
	})
	if err != nil {
		t.Error(err)
	}
	if !started {
		t.Fatal("update callback did not run")
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	got, ok, err := pg.Get(ctx, rec.ID)
	if err != nil || !ok || got.Status != httpapi.StatusRunning {
		t.Fatalf("update not persisted: found=%v err=%v", ok, err)
	}
}
