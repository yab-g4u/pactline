use pactline_config::PactlineConfig;
use pactline_errors::{PactlineError, Result};
use solana_commitment_config::CommitmentConfig;
use solana_pubkey::Pubkey;
use solana_rpc_client::rpc_client::RpcClient;
use std::sync::Arc;

#[derive(Clone)]
pub struct DevnetClient {
    rpc: Arc<RpcClient>,
}

impl std::fmt::Debug for DevnetClient {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("DevnetClient")
            .finish_non_exhaustive()
    }
}

impl DevnetClient {
    pub fn new(rpc_url: impl Into<String>) -> Result<Self> {
        let rpc_url = rpc_url.into();
        if !rpc_url.starts_with("https://") && !rpc_url.starts_with("http://") {
            return Err(PactlineError::Configuration {
                key: "PACTLINE_RPC_URL".to_owned(),
                message: "must be an HTTP(S) URL".to_owned(),
            });
        }
        Ok(Self {
            rpc: Arc::new(RpcClient::new_with_commitment(
                rpc_url,
                CommitmentConfig::confirmed(),
            )),
        })
    }

    pub fn from_config(config: &PactlineConfig) -> Result<Self> {
        config.validate()?;
        Self::new(config.rpc_url.clone())
    }

    pub fn rpc(&self) -> &RpcClient {
        &self.rpc
    }

    pub fn health(&self) -> Result<()> {
        self.rpc
            .get_health()
            .map_err(|error| PactlineError::Rpc(error.to_string()))
    }

    pub fn balance(&self, address: &Pubkey) -> Result<u64> {
        self.rpc
            .get_balance_with_commitment(address, CommitmentConfig::confirmed())
            .map(|response| response.value)
            .map_err(|error| PactlineError::Rpc(error.to_string()))
    }
}

pub trait AccountGateway {
    fn get_account_data(&self, address: &Pubkey) -> Result<Vec<u8>>;
}

impl AccountGateway for DevnetClient {
    fn get_account_data(&self, address: &Pubkey) -> Result<Vec<u8>> {
        let account = self
            .rpc
            .get_account_with_commitment(address, CommitmentConfig::confirmed())
            .map_err(|error| PactlineError::Rpc(error.to_string()))?
            .value
            .ok_or_else(|| PactlineError::Account(format!("account {address} was not found")))?;
        Ok(account.data)
    }
}
