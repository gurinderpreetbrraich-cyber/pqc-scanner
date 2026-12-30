package store

import (
	"context"
	"errors"
	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/jackc/pgx/v5"
	"time"
)

func (p *Postgres) ListMonitors(ctx context.Context) ([]httpapi.Monitor, error) {
	rows, err := p.pool.Query(ctx, `SELECT id::text,host,next_run,state,scan_id FROM private_monitors WHERE workspace=$1 ORDER BY host`, httpapi.Workspace(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []httpapi.Monitor{}
	for rows.Next() {
		var v httpapi.Monitor
		if err := rows.Scan(&v.ID, &v.Host, &v.Next, &v.State, &v.ScanID); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
func (p *Postgres) AddMonitor(ctx context.Context, v httpapi.Monitor) (bool, error) {
	tag, err := p.pool.Exec(ctx, `INSERT INTO private_monitors(id,workspace,host,next_run,state) VALUES($1,$2,$3,$4,$5) ON CONFLICT(workspace,host) DO NOTHING`, v.ID, httpapi.Workspace(ctx), v.Host, v.Next, v.State)
	return tag.RowsAffected() > 0, err
}
func (p *Postgres) RemoveMonitor(ctx context.Context, id string) (bool, error) {
	tag, err := p.pool.Exec(ctx, `DELETE FROM private_monitors WHERE workspace=$1 AND id::text=$2`, httpapi.Workspace(ctx), id)
	return tag.RowsAffected() > 0, err
}
func (p *Postgres) ClaimMonitor(ctx context.Context, now time.Time) (httpapi.Monitor, bool, error) {
	var v httpapi.Monitor
	err := p.pool.QueryRow(ctx, `UPDATE private_monitors SET next_run=$2,state='running',scan_id=''
 WHERE id=(SELECT id FROM private_monitors WHERE next_run<=$1 ORDER BY next_run LIMIT 1 FOR UPDATE SKIP LOCKED)
 RETURNING id::text,host,workspace,next_run,state`, now, now.Add(time.Hour)).Scan(&v.ID, &v.Host, &v.Scope, &v.Next, &v.State)
	if errors.Is(err, pgx.ErrNoRows) {
		return v, false, nil
	}
	return v, err == nil, err
}
func (p *Postgres) FinishMonitor(ctx context.Context, v httpapi.Monitor, lease time.Time) error {
	_, err := p.pool.Exec(ctx, `UPDATE private_monitors SET next_run=$1,state=$2,scan_id=$3 WHERE id=$4 AND workspace=$5 AND next_run=$6`, v.Next, v.State, v.ScanID, v.ID, httpapi.Workspace(ctx), lease)
	return err
}
