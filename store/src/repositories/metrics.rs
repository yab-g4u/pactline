use pactline_errors::{PactlineError, Result};
use pactline_network::MetricSample;
use pactline_types::ProbeOutcome;
use sqlx::{FromRow, PgPool};

#[derive(Debug, Clone, PartialEq, Eq, FromRow)]
pub struct MetricRecord {
    pub id: i64,
    pub provider_id: String,
    pub outcome: String,
    pub latency_ms: i64,
    pub observed_at_ms: i64,
    pub status_code: Option<i32>,
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub struct MetricRepository {
    pool: PgPool,
}

impl MetricRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn insert(
        &self,
        sample: &MetricSample,
        status_code: Option<u16>,
        error: Option<&str>,
    ) -> Result<i64> {
        let outcome = match sample.outcome {
            ProbeOutcome::Healthy => "healthy",
            ProbeOutcome::Degraded => "degraded",
            ProbeOutcome::Unavailable => "unavailable",
        };
        sqlx::query_scalar::<_, i64>(
            "INSERT INTO provider_metrics (provider_id, outcome, latency_ms, observed_at_ms, status_code, error)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id",
        )
        .bind(&sample.provider.0)
        .bind(outcome)
        .bind(i64::try_from(sample.latency_ms).map_err(|_| PactlineError::InvalidValue {
            field: "latency_ms",
            message: "does not fit in a database integer".to_owned(),
        })?)
        .bind(i64::try_from(sample.observed_at.0).map_err(|_| PactlineError::InvalidValue {
            field: "observed_at_ms",
            message: "does not fit in a database integer".to_owned(),
        })?)
        .bind(status_code.map(i32::from))
        .bind(error)
        .fetch_one(&self.pool)
        .await
        .map_err(|error| PactlineError::Persistence(error.to_string()))
    }
}
