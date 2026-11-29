use pactline_errors::{PactlineError, Result};
use std::time::Duration;

pub const DEVNET_RPC_URL: &str = "https://api.devnet.solana.com";
pub const DEVNET_PROGRAM_ID: &str = "64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4";
pub const DEVNET_USDC_MINT: &str = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
pub const SPL_TOKEN_PROGRAM_ID: &str = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PactlineConfig {
    pub rpc_url: String,
    pub program_id: String,
    pub usdc_mint: String,
    pub token_program: String,
    pub database_url: Option<String>,
    pub provider_urls: Vec<String>,
    pub monitor_interval: Duration,
}

impl Default for PactlineConfig {
    fn default() -> Self {
        Self {
            rpc_url: DEVNET_RPC_URL.to_owned(),
            program_id: DEVNET_PROGRAM_ID.to_owned(),
            usdc_mint: DEVNET_USDC_MINT.to_owned(),
            token_program: SPL_TOKEN_PROGRAM_ID.to_owned(),
            database_url: None,
            provider_urls: Vec::new(),
            monitor_interval: Duration::from_secs(30),
        }
    }
}

impl PactlineConfig {
    pub fn from_env() -> Result<Self> {
        let mut config = Self::default();
        config.rpc_url = env_or_default("PACTLINE_RPC_URL", &config.rpc_url);
        config.program_id = env_or_default("PACTLINE_PROGRAM_ID", &config.program_id);
        config.usdc_mint = env_or_default("PACTLINE_USDC_MINT", &config.usdc_mint);
        config.token_program = env_or_default("PACTLINE_TOKEN_PROGRAM", &config.token_program);
        config.database_url = std::env::var("DATABASE_URL")
            .ok()
            .filter(|value| !value.trim().is_empty());
        config.provider_urls = std::env::var("PROVIDER_URLS")
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
            .collect();

        let interval_ms = std::env::var("MONITOR_INTERVAL_MS")
            .unwrap_or_else(|_| config.monitor_interval.as_millis().to_string())
            .parse::<u64>()
            .map_err(|_| {
                configuration_error("MONITOR_INTERVAL_MS", "must be a positive integer")
            })?;
        if interval_ms == 0 {
            return Err(configuration_error(
                "MONITOR_INTERVAL_MS",
                "must be greater than zero",
            ));
        }
        config.monitor_interval = Duration::from_millis(interval_ms);
        config.validate()?;
        Ok(config)
    }

    pub fn validate(&self) -> Result<()> {
        if !self.rpc_url.starts_with("https://") && !self.rpc_url.starts_with("http://") {
            return Err(configuration_error(
                "PACTLINE_RPC_URL",
                "must be an HTTP(S) URL",
            ));
        }
        if self.program_id.trim().is_empty() {
            return Err(configuration_error(
                "PACTLINE_PROGRAM_ID",
                "must not be empty",
            ));
        }
        if self.usdc_mint.trim().is_empty() {
            return Err(configuration_error(
                "PACTLINE_USDC_MINT",
                "must not be empty",
            ));
        }
        if self.token_program.trim().is_empty() {
            return Err(configuration_error(
                "PACTLINE_TOKEN_PROGRAM",
                "must not be empty",
            ));
        }
        for (index, url) in self.provider_urls.iter().enumerate() {
            if !url.starts_with("https://") && !url.starts_with("http://") {
                return Err(configuration_error(
                    "PROVIDER_URLS",
                    &format!("entry {index} must be an HTTP(S) URL"),
                ));
            }
        }
        Ok(())
    }
}

fn env_or_default(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_owned())
}

fn configuration_error(key: &str, message: &str) -> PactlineError {
    PactlineError::Configuration {
        key: key.to_owned(),
        message: message.to_owned(),
    }
}
