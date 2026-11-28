CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    endpoint TEXT NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_metrics (
    id BIGSERIAL PRIMARY KEY,
    provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    outcome TEXT NOT NULL CHECK (outcome IN ('healthy', 'degraded', 'unavailable')),
    latency_ms BIGINT NOT NULL CHECK (latency_ms >= 0),
    observed_at_ms BIGINT NOT NULL,
    status_code INTEGER,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_metrics_provider_time_idx
    ON provider_metrics (provider_id, observed_at_ms DESC);

CREATE TABLE IF NOT EXISTS incidents (
    id BIGSERIAL PRIMARY KEY,
    provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK (state IN ('open', 'resolved')),
    started_at_ms BIGINT NOT NULL,
    ended_at_ms BIGINT,
    failed_samples INTEGER NOT NULL CHECK (failed_samples > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS incidents_provider_time_idx
    ON incidents (provider_id, started_at_ms DESC);
