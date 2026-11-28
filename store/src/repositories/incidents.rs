use pactline_errors::{PactlineError, Result};
use pactline_network::Incident;
use sqlx::{FromRow, PgPool};

#[derive(Debug, Clone, PartialEq, Eq, FromRow)]
pub struct IncidentRecord {
    pub id: i64,
    pub provider_id: String,
    pub state: String,
    pub started_at_ms: i64,
    pub ended_at_ms: Option<i64>,
    pub failed_samples: i32,
}

#[derive(Debug, Clone)]
pub struct IncidentRepository {
    pool: PgPool,
}

impl IncidentRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn insert(&self, incident: &Incident) -> Result<i64> {
        let state = match incident.state {
            pactline_network::IncidentState::Open => "open",
            pactline_network::IncidentState::Resolved => "resolved",
        };
        sqlx::query_scalar::<_, i64>(
            "INSERT INTO incidents (provider_id, state, started_at_ms, ended_at_ms, failed_samples)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id",
        )
        .bind(&incident.provider.0)
        .bind(state)
        .bind(
            i64::try_from(incident.started_at.0).map_err(|_| PactlineError::InvalidValue {
                field: "started_at_ms",
                message: "does not fit in a database integer".to_owned(),
            })?,
        )
        .bind(
            incident
                .ended_at
                .map(|value| i64::try_from(value.0))
                .transpose()
                .map_err(|_| PactlineError::InvalidValue {
                    field: "ended_at_ms",
                    message: "does not fit in a database integer".to_owned(),
                })?,
        )
        .bind(
            i32::try_from(incident.failed_samples).map_err(|_| PactlineError::InvalidValue {
                field: "failed_samples",
                message: "does not fit in a database integer".to_owned(),
            })?,
        )
        .fetch_one(&self.pool)
        .await
        .map_err(|error| PactlineError::Persistence(error.to_string()))
    }
}
