// Package store provides Postgres persistence for scan records.
package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

const schema = `
-- Serialize schema bootstrap across API replicas and concurrent test packages.
SELECT pg_advisory_xact_lock(75120340);
CREATE TABLE IF NOT EXISTS ai_usage (
 workspace TEXT PRIMARY KEY CHECK (btrim(workspace) <> ''),
 window_start TIMESTAMPTZ NOT NULL, attempts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS member_preferences (
 workspace TEXT NOT NULL CHECK(workspace <> ''),
 actor TEXT NOT NULL CHECK(actor <> ''),
 onboarded BOOLEAN NOT NULL, regressions BOOLEAN NOT NULL, retries BOOLEAN NOT NULL,
 PRIMARY KEY(workspace,actor)
);
CREATE TABLE IF NOT EXISTS workspace_events (
 seq BIGSERIAL PRIMARY KEY, workspace TEXT NOT NULL CHECK(workspace <> ''),
 actor TEXT NOT NULL, happened_at TIMESTAMPTZ NOT NULL, action TEXT NOT NULL,
 resource TEXT NOT NULL, status INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS workspace_events_recent ON workspace_events(workspace,seq DESC);
CREATE TABLE IF NOT EXISTS scans (
	id         UUID PRIMARY KEY,
	host       TEXT NOT NULL,
	status     TEXT NOT NULL CHECK (status IN ('queued','running','complete','failed')),
	report     JSONB,
	error      TEXT NOT NULL DEFAULT '',
	created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scans_host_created_idx ON scans (host, created_at DESC);
CREATE INDEX IF NOT EXISTS scans_created_idx ON scans (created_at DESC);
ALTER TABLE scans ADD COLUMN IF NOT EXISTS workspace TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS workspace_scans (
 LIKE scans INCLUDING ALL,
 CHECK (workspace <> '')
);
CREATE INDEX IF NOT EXISTS workspace_recent ON workspace_scans(workspace, created_at DESC);
CREATE INDEX IF NOT EXISTS workspace_host_recent ON workspace_scans(workspace, host, created_at DESC);
CREATE TABLE IF NOT EXISTS private_monitors (
 id UUID PRIMARY KEY,
 workspace TEXT NOT NULL CHECK(workspace <> ''),
 host TEXT NOT NULL,
 next_run TIMESTAMPTZ NOT NULL,
 state TEXT NOT NULL,
 scan_id TEXT NOT NULL DEFAULT '',
 UNIQUE(workspace,host)
);
CREATE INDEX IF NOT EXISTS private_monitors_due ON private_monitors(next_run);
CREATE TABLE IF NOT EXISTS watches (
	id           UUID PRIMARY KEY,
	host         TEXT NOT NULL,
	email        TEXT NOT NULL,
	token        TEXT NOT NULL UNIQUE,
	confirmed    BOOLEAN NOT NULL DEFAULT false,
	created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
	last_scan_at TIMESTAMPTZ,
	UNIQUE (host, email)
);
`

type Postgres struct{ pool *pgxpool.Pool }

// New connects, verifies, and applies the (idempotent) schema.
func New(ctx context.Context, databaseURL string) (*Postgres, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	cfg.MaxConns = 5
	cfg.MinConns = 0 // scale-to-zero friendly (Neon free tier)
	cfg.MaxConnIdleTime = 5 * time.Minute
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	if _, err := pool.Exec(ctx, schema); err != nil {
		pool.Close()
		return nil, fmt.Errorf("apply schema: %w", err)
	}
	return &Postgres{pool: pool}, nil
}

func (p *Postgres) Close() { p.pool.Close() }

// Keep private rows invisible even to older API instances during rollout.
// Only fixed SQL identifiers are returned. The tenant is always a bound value.
func scanTable(ctx context.Context) string {
	if httpapi.Workspace(ctx) != "" {
		return "workspace_scans"
	}
	return "scans"
}

func (p *Postgres) Create(ctx context.Context, rec *httpapi.Record) error {
	_, err := p.pool.Exec(ctx,
		`INSERT INTO `+scanTable(ctx)+` (id, host, status, created_at,workspace) VALUES ($1,$2,$3,$4,$5)`,
		rec.ID, rec.Host, rec.Status, rec.CreatedAt, httpapi.Workspace(ctx))
	return err
}

func (p *Postgres) Get(ctx context.Context, id string) (*httpapi.Record, bool, error) {
	var rec httpapi.Record
	var reportJSON []byte
	err := p.pool.QueryRow(ctx,
		`SELECT id::text, host, status, report, error, created_at FROM `+scanTable(ctx)+` WHERE id=$1 AND workspace=$2`, id, httpapi.Workspace(ctx)).
		Scan(&rec.ID, &rec.Host, &rec.Status, &reportJSON, &rec.Error, &rec.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	if len(reportJSON) > 0 {
		var rep scan.Report
		if err := json.Unmarshal(reportJSON, &rep); err != nil {
			return nil, false, fmt.Errorf("decode report: %w", err)
		}
		rec.Report = &rep
	}
	return &rec, true, nil
}

// Update loads, mutates, and writes back in one transaction with row lock.
func (p *Postgres) Update(ctx context.Context, id string, fn func(*httpapi.Record)) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Take UPDATE's table lock before SELECT FOR UPDATE. Otherwise schema
	// bootstrap can hold a SHARE lock for index creation and wait for our
	// row-share lock during ALTER while we wait to upgrade for UPDATE.
	// ROW EXCLUSIVE is compatible with other writers. The row lock below
	// still serializes mutations to the same scan.
	table := scanTable(ctx)
	if _, err := tx.Exec(ctx, "LOCK TABLE "+table+" IN ROW EXCLUSIVE MODE"); err != nil {
		return err
	}
	var rec httpapi.Record
	var reportJSON []byte
	err = tx.QueryRow(ctx,
		`SELECT id::text, host, status, report, error, created_at FROM `+table+` WHERE id=$1 AND workspace=$2 FOR UPDATE`, id, httpapi.Workspace(ctx)).
		Scan(&rec.ID, &rec.Host, &rec.Status, &reportJSON, &rec.Error, &rec.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if len(reportJSON) > 0 {
		var rep scan.Report
		if err := json.Unmarshal(reportJSON, &rep); err != nil {
			return err
		}
		rec.Report = &rep
	}
	fn(&rec)
	var out []byte
	if rec.Report != nil {
		out, err = json.Marshal(rec.Report)
		if err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx,
		`UPDATE `+table+` SET host=$2, status=$3, report=$4, error=$5, updated_at=now() WHERE id=$1 AND workspace=$6`,
		rec.ID, rec.Host, rec.Status, out, rec.Error, httpapi.Workspace(ctx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p *Postgres) ListByHost(ctx context.Context, host string, limit int) ([]*httpapi.Record, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := p.pool.Query(ctx,
		`SELECT id::text, host, status, report, error, created_at
		 FROM `+scanTable(ctx)+` WHERE workspace=$3 AND ($1::text='' OR host=$1) ORDER BY created_at DESC LIMIT $2`, host, limit, httpapi.Workspace(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*httpapi.Record
	for rows.Next() {
		var rec httpapi.Record
		var reportJSON []byte
		if err := rows.Scan(&rec.ID, &rec.Host, &rec.Status, &reportJSON, &rec.Error, &rec.CreatedAt); err != nil {
			return nil, err
		}
		if len(reportJSON) > 0 {
			var rep scan.Report
			if err := json.Unmarshal(reportJSON, &rep); err != nil {
				return nil, fmt.Errorf("decode report: %w", err)
			}
			rec.Report = &rep
		}
		out = append(out, &rec)
	}
	return out, rows.Err()
}

func (p *Postgres) CreateWatch(ctx context.Context, w *httpapi.Watch) (bool, error) {
	tag, err := p.pool.Exec(ctx,
		`INSERT INTO watches (id, host, email, token, created_at) VALUES ($1,$2,$3,$4,$5)
		 ON CONFLICT (host, email) DO UPDATE SET token=EXCLUDED.token, created_at=EXCLUDED.created_at WHERE NOT watches.confirmed`,
		w.ID, w.Host, w.Email, w.Token, w.CreatedAt)
	return tag.RowsAffected() > 0, err
}

func (p *Postgres) ConfirmWatch(ctx context.Context, token string) (bool, error) {
	tag, err := p.pool.Exec(ctx, `UPDATE watches SET confirmed=true WHERE token=$1`, token)
	return tag.RowsAffected() > 0, err
}

func (p *Postgres) DeleteWatch(ctx context.Context, token string) (bool, error) {
	tag, err := p.pool.Exec(ctx, `DELETE FROM watches WHERE token=$1`, token)
	return tag.RowsAffected() > 0, err
}

func (p *Postgres) DueWatches(ctx context.Context, before time.Time, limit int) ([]*httpapi.Watch, error) {
	rows, err := p.pool.Query(ctx,
		`SELECT id::text, host, email, token, confirmed, created_at, last_scan_at
		 FROM watches WHERE confirmed AND (last_scan_at IS NULL OR last_scan_at < $1)
		 ORDER BY last_scan_at NULLS FIRST LIMIT $2`, before, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*httpapi.Watch
	for rows.Next() {
		var w httpapi.Watch
		if err := rows.Scan(&w.ID, &w.Host, &w.Email, &w.Token, &w.Confirmed, &w.CreatedAt, &w.LastScanAt); err != nil {
			return nil, err
		}
		out = append(out, &w)
	}
	return out, rows.Err()
}

func (p *Postgres) MarkWatchScanned(ctx context.Context, id string, at time.Time) error {
	_, err := p.pool.Exec(ctx, `UPDATE watches SET last_scan_at=$2 WHERE id=$1`, id, at)
	return err
}

func (p *Postgres) Ping(ctx context.Context) error { return p.pool.Ping(ctx) }

// ReservePlan charges attempts before dispatch, including upstream failures.
// A single row per workspace bounds storage and serializes concurrent replicas.
func (p *Postgres) ReservePlan(ctx context.Context, workspace string) (bool, error) {
	tag, err := p.pool.Exec(ctx, `
 INSERT INTO ai_usage AS usage (workspace,window_start,attempts)
 VALUES ($1,date_trunc('hour',now(),'UTC'),1)
 ON CONFLICT (workspace) DO UPDATE SET
 window_start=EXCLUDED.window_start,
 attempts=CASE WHEN usage.window_start < EXCLUDED.window_start THEN 1 ELSE usage.attempts+1 END
 WHERE usage.window_start < EXCLUDED.window_start
 OR (usage.window_start = EXCLUDED.window_start AND usage.attempts < 10)`, workspace)
	return tag.RowsAffected() == 1, err
}
