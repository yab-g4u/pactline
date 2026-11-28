use pactline_errors::{PactlineError, Result};
use sqlx::{postgres::PgPoolOptions, PgPool};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct Database {
    pool: PgPool,
}

impl Database {
    pub async fn connect(url: &str) -> Result<Self> {
        let pool = PgPoolOptions::new()
            .max_connections(5)
            .acquire_timeout(Duration::from_secs(5))
            .connect(url)
            .await
            .map_err(|error| PactlineError::Persistence(error.to_string()))?;
        Ok(Self { pool })
    }

    pub async fn connect_and_migrate(url: &str) -> Result<Self> {
        let database = Self::connect(url).await?;
        database.migrate().await?;
        Ok(database)
    }

    pub async fn migrate(&self) -> Result<()> {
        sqlx::migrate!("./migrations")
            .run(&self.pool)
            .await
            .map_err(|error| PactlineError::Persistence(error.to_string()))
    }

    pub const fn pool(&self) -> &PgPool {
        &self.pool
    }
}
