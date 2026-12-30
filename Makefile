GO ?= go
COMPOSE ?= docker compose
export HOST

.PHONY: setup test lint contract-check scan dev dev-memory db-up db-down

setup:
	$(GO) version
	node --version
	cd apps/api && $(GO) mod download
	cd apps/web && npm ci

test: lint contract-check
	cd apps/web && npm test
	cd apps/api && $(GO) test -race -count=1 ./...
	cd apps/web && npm run build

lint:
	cd apps/api && $(GO) vet ./...
	cd apps/web && npm run lint && npm run typecheck

contract-check:
	@set -eu; tmp=$$(mktemp); trap 'rm -f "$$tmp"' EXIT; \
	cd apps/web; \
	./node_modules/.bin/openapi-typescript ../../packages/contracts/openapi.yaml -o "$$tmp"; \
	diff -u src/lib/api-types.ts "$$tmp"

scan:
	@test -n "$$HOST" || { echo "Provide an authorized domain with HOST=..."; exit 1; }
	cd apps/api && $(GO) run ./cmd/pqcscan "$$HOST"

db-up:
	$(COMPOSE) up -d --wait postgres

db-down:
	$(COMPOSE) down

dev: db-up
	DATABASE_URL="$${DATABASE_URL:-postgres://pqc:pqc_local_only@localhost:5432/pqc_dev?sslmode=disable}" $(MAKE) dev-servers

dev-memory:
	DATABASE_URL= $(MAKE) dev-servers

.PHONY: dev-servers
dev-servers:
	@set -eu; tmp=$$(mktemp -d); \
	trap 'for pid in $$pids; do kill "$$pid" 2>/dev/null || true; done; wait; rm -rf "$$tmp"' EXIT; \
	trap 'exit 130' INT TERM; \
	pids=""; \
	(cd apps/api && $(GO) build -o "$$tmp/api" ./cmd/api); \
	"$$tmp/api" & api=$$!; pids="$$api"; \
	(cd apps/web && exec ./node_modules/.bin/next dev --hostname localhost --port 3000) & web=$$!; pids="$$api $$web"; \
	while kill -0 "$$api" && kill -0 "$$web"; do sleep 1; done; \
	echo "A development server stopped unexpectedly"; exit 1
