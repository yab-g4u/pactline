CARGO ?= cargo
NPM ?= npm
ANCHOR ?= anchor

.PHONY: bootstrap rust-check ts-check test anchor-check anchor-build anchor-test dev dev-web dev-monitor check clean

bootstrap:
	$(NPM) install
	$(CARGO) fetch

rust-check:
	$(CARGO) fmt --all -- --check
	$(CARGO) check --workspace --all-targets
	$(CARGO) test --workspace --all-targets

ts-check:
	$(NPM) run typecheck
	$(NPM) test
	$(NPM) run build

test:
	$(CARGO) test --workspace --all-targets
	$(NPM) test

anchor-check:
	$(ANCHOR) --version
	$(ANCHOR) build

anchor-build:
	$(ANCHOR) build

anchor-test:
	$(ANCHOR) test

dev:
	$(NPM) run dev

dev-web:
	$(NPM) run dev --workspace=apps/web

dev-monitor:
	$(NPM) run dev --workspace=apps/monitor

check:
	$(MAKE) rust-check
	$(MAKE) ts-check
	$(MAKE) anchor-check

clean:
	$(CARGO) clean
	rm -rf apps/*/dist apps/*/.next
