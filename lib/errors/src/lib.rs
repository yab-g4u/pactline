use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PactlineError {
    Configuration {
        key: String,
        message: String,
    },
    InvalidValue {
        field: &'static str,
        message: String,
    },
    Probe {
        provider: String,
        message: String,
    },
    Persistence(String),
    Rpc(String),
    Account(String),
}

impl fmt::Display for PactlineError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Configuration { key, message } => {
                write!(formatter, "configuration {key}: {message}")
            }
            Self::InvalidValue { field, message } => {
                write!(formatter, "invalid {field}: {message}")
            }
            Self::Probe { provider, message } => {
                write!(formatter, "provider probe {provider}: {message}")
            }
            Self::Persistence(message) => write!(formatter, "persistence error: {message}"),
            Self::Rpc(message) => write!(formatter, "Solana RPC error: {message}"),
            Self::Account(message) => write!(formatter, "account error: {message}"),
        }
    }
}

impl std::error::Error for PactlineError {}

pub type Result<T> = std::result::Result<T, PactlineError>;
