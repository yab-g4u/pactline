CARGO ?= cargo
PNPM ?= pnpm
ANCHOR ?= anchor

.PHONY: bootstrap rust-check ts-check test anchor-check anchor-build anchor-test dev dev-web dev-monitor check clean

bootstrap:
	$(PNPM) install
	$(CARGO) fetch

rust-check:
	$(CARGO) fmt --all -- --check
	$(CARGO) check --workspace --all-targets
	$(CARGO) test --workspace --all-targets

ts-check:
	$(PNPM) typecheck
	$(PNPM) test
	$(PNPM) build

test:
	$(CARGO) test --workspace --all-targets
	$(PNPM) test

anchor-check:
	$(ANCHOR) --version
	$(ANCHOR) build

anchor-build:
	$(ANCHOR) build

anchor-test:
	$(ANCHOR) test

dev:
	$(PNPM) dev

dev-web:
	$(PNPM) --filter pactline-web dev

dev-monitor:
	$(PNPM) --filter pactline-monitor dev

check:
	$(MAKE) rust-check
	$(MAKE) ts-check
	$(MAKE) anchor-check

clean:
	$(CARGO) clean
	$(PNPM) -r exec rm -rf dist .next
