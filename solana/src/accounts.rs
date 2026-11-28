use borsh::{BorshDeserialize, BorshSerialize};
use pactline_errors::{PactlineError, Result};
use sha2::{Digest, Sha256};
use solana_pubkey::Pubkey;

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize)]
pub struct ProviderAccount {
    pub authority: Pubkey,
    pub active: bool,
    pub guarantees_created: u64,
    pub bump: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, BorshDeserialize)]
pub enum GuaranteeState {
    Pending,
    Active,
    Disputed,
    Settled,
    Closed,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize)]
pub struct GuaranteeAccount {
    pub provider: Pubkey,
    pub beneficiary: Pubkey,
    pub id: u64,
    pub amount: u64,
    pub expires_at: i64,
    pub collateral: u64,
    pub state: GuaranteeState,
    pub guarantee_bump: u8,
    pub vault_bump: u8,
    pub claim_bump: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
pub enum AttestationOutcome {
    Passed,
    Breached,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, BorshDeserialize)]
pub enum ClaimState {
    Evidence,
    Open,
    Resolved,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize)]
pub struct ClaimAccount {
    pub guarantee: Pubkey,
    pub attester: Pubkey,
    pub outcome: AttestationOutcome,
    pub evidence_hash: [u8; 32],
    pub observed_at: i64,
    pub state: ClaimState,
    pub bump: u8,
}

pub fn decode_provider(data: &[u8]) -> Result<ProviderAccount> {
    decode(data, "provider")
}

pub fn decode_guarantee(data: &[u8]) -> Result<GuaranteeAccount> {
    decode(data, "guarantee")
}

pub fn decode_claim(data: &[u8]) -> Result<ClaimAccount> {
    decode(data, "claim")
}

fn decode<T: BorshDeserialize>(data: &[u8], account_name: &str) -> Result<T> {
    let discriminator = account_discriminator(account_name);
    if data.len() < discriminator.len() || data[..discriminator.len()] != discriminator {
        return Err(PactlineError::Account(format!(
            "invalid {account_name} account discriminator"
        )));
    }
    T::try_from_slice(&data[discriminator.len()..])
        .map_err(|error| PactlineError::Account(format!("invalid {account_name} data: {error}")))
}

pub fn account_discriminator(account_name: &str) -> [u8; 8] {
    let hash = Sha256::digest(format!("account:{account_name}").as_bytes());
    let mut discriminator = [0_u8; 8];
    discriminator.copy_from_slice(&hash[..8]);
    discriminator
}
