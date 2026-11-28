use pactline_errors::{PactlineError, Result};
use pactline_types::ProviderId;
use sqlx::{FromRow, PgPool};

#[derive(Debug, Clone, PartialEq, Eq, FromRow)]
pub struct ProviderRecord {
    pub id: String,
    pub name: String,
    pub endpoint: String,
    pub active: bool,
}

#[derive(Debug, Clone)]
pub struct ProviderRepository {
    pool: PgPool,
}

impl ProviderRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn upsert(&self, provider: &ProviderRecord) -> Result<()> {
        sqlx::query(
            "INSERT INTO providers (id, name, endpoint, active)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (id) DO UPDATE
             SET name = EXCLUDED.name, endpoint = EXCLUDED.endpoint, active = EXCLUDED.active",
        )
        .bind(&provider.id)
        .bind(&provider.name)
        .bind(&provider.endpoint)
        .bind(provider.active)
        .execute(&self.pool)
        .await
        .map_err(|error| PactlineError::Persistence(error.to_string()))?;
        Ok(())
    }

    pub async fn find(&self, id: &ProviderId) -> Result<Option<ProviderRecord>> {
        sqlx::query_as::<_, ProviderRecord>(
            "SELECT id, name, endpoint, active FROM providers WHERE id = $1",
        )
        .bind(&id.0)
        .fetch_optional(&self.pool)
        .await
        .map_err(|error| PactlineError::Persistence(error.to_string()))
    }
}
