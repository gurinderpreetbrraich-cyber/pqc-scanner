package store

import (
	"context"
	"errors"
	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/jackc/pgx/v5"
)

func (p *Postgres) Preferences(ctx context.Context, actor string) (httpapi.Preferences, error) {
	var v httpapi.Preferences
	err := p.pool.QueryRow(ctx, `SELECT onboarded,regressions,retries FROM member_preferences WHERE workspace=$1 AND actor=$2`, httpapi.Workspace(ctx), actor).Scan(&v.Onboarded, &v.Regressions, &v.Retries)
	if errors.Is(err, pgx.ErrNoRows) {
		return httpapi.Preferences{Regressions: true, Retries: true}, nil
	}
	return v, err
}
func (p *Postgres) SavePreferences(ctx context.Context, actor string, v httpapi.Preferences) error {
	_, err := p.pool.Exec(ctx, `INSERT INTO member_preferences(workspace,actor,onboarded,regressions,retries) VALUES($1,$2,$3,$4,$5) ON CONFLICT(workspace,actor) DO UPDATE SET onboarded=$3,regressions=$4,retries=$5`, httpapi.Workspace(ctx), actor, v.Onboarded, v.Regressions, v.Retries)
	return err
}
func (p *Postgres) AppendEvent(ctx context.Context, e httpapi.Event) error {
	_, err := p.pool.Exec(ctx, `INSERT INTO workspace_events(workspace,actor,happened_at,action,resource,status) VALUES($1,$2,$3,$4,$5,$6)`, httpapi.Workspace(ctx), e.Actor, e.At, e.Action, e.Resource, e.Status)
	return err
}
func (p *Postgres) RecentEvents(ctx context.Context) ([]httpapi.Event, error) {
	rows, err := p.pool.Query(ctx, `SELECT happened_at,actor,action,resource,status FROM workspace_events WHERE workspace=$1 ORDER BY seq DESC LIMIT 100`, httpapi.Workspace(ctx))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []httpapi.Event{}
	for rows.Next() {
		var e httpapi.Event
		if err := rows.Scan(&e.At, &e.Actor, &e.Action, &e.Resource, &e.Status); err != nil {
			return nil, err
		}
		result = append(result, e)
	}
	return result, rows.Err()
}
