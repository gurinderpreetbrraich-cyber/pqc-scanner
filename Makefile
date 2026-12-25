HOST ?= cloudflare.com
GO ?= go

.PHONY: setup test lint scan dev db-up db-down

setup:
	$(GO) version
	node --version
	cd apps/api && $(GO) mod download

test:
	cd apps/api && $(GO) vet ./... && $(GO) test ./...

lint:
	cd apps/api && $(GO) vet ./...

scan:
	cd apps/api && $(GO) run ./cmd/pqcscan $(HOST)

db-up:
	docker compose up -d postgres

db-down:
	docker compose down

dev: db-up
	@echo "API and web dev servers land here as they are built."
