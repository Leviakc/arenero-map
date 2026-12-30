.PHONY: db-up db-down dev-back dev-front build-back build-front build test-back test-front lint-front

COMPOSE ?= podman compose

db-up:
	$(COMPOSE) up -d

db-down:
	$(COMPOSE) down

dev-back:
	cd backend && go run ./cmd/api

dev-front:
	cd frontend && pnpm dev

build-back:
	cd backend && go build -o bin/api ./cmd/api

build-front:
	cd frontend && pnpm build

build: build-back build-front

test-back:
	cd backend && go test ./...

test-front:
	cd frontend && pnpm test -- --run

lint-front:
	cd frontend && pnpm lint
