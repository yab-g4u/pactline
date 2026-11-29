use pactline_config::PactlineConfig;
use pactline_errors::{PactlineError, Result};
use solana_commitment_config::CommitmentConfig;
use solana_instruction::Instruction;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_rpc_client::rpc_client::RpcClient;
use solana_signature::Signature;
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use std::sync::Arc;

use crate::transactions::compile_unsigned_message;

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

    pub fn account_owner(&self, address: &Pubkey) -> Result<Pubkey> {
        self.rpc
            .get_account_with_commitment(address, CommitmentConfig::confirmed())
            .map_err(|error| PactlineError::Rpc(error.to_string()))?
            .value
            .map(|account| account.owner)
            .ok_or_else(|| PactlineError::Account(format!("account {address} was not found")))
    }

    pub fn send_instruction(&self, payer: &Keypair, instruction: Instruction) -> Result<Signature> {
        let blockhash = self
            .rpc
            .get_latest_blockhash()
            .map_err(|error| PactlineError::Rpc(error.to_string()))?;
        let message = compile_unsigned_message(&payer.pubkey(), &[instruction], blockhash)?;
        let transaction = VersionedTransaction::try_new(message, std::slice::from_ref(payer))
            .map_err(|error| PactlineError::InvalidValue {
                field: "transaction_signatures",
                message: error.to_string(),
            })?;
        self.submit(&transaction)
    }

    pub fn submit(&self, transaction: &VersionedTransaction) -> Result<Signature> {
        let signature = self
            .rpc
            .send_transaction(transaction)
            .map_err(|error| PactlineError::Rpc(error.to_string()))?;
        let confirmed = self
            .rpc
            .confirm_transaction_with_commitment(&signature, CommitmentConfig::confirmed())
            .map_err(|error| PactlineError::Rpc(error.to_string()))?;
        if !confirmed.value {
            return Err(PactlineError::Rpc(format!(
                "transaction {signature} was not confirmed"
            )));
        }
        Ok(signature)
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
