use borsh::{BorshDeserialize, BorshSerialize};
use pactline_errors::{PactlineError, Result};
use sha2::{Digest, Sha256};
use solana_pubkey::Pubkey;

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
pub struct ProviderAccount {
    pub authority: Pubkey,
    pub settlement_authority: Pubkey,
    pub active: bool,
    pub guarantees_created: u64,
    pub bump: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
pub enum GuaranteeState {
    Pending,
    Active,
    Disputed,
    Settled,
    Closed,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
pub struct GuaranteeAccount {
    pub provider: Pubkey,
    pub beneficiary: Pubkey,
    pub id: u64,
    pub amount: u64,
    pub expires_at: i64,
    pub collateral: u64,
    pub mint: Pubkey,
    pub token_program: Pubkey,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
pub enum ClaimState {
    Evidence,
    Open,
    Resolved,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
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
    decode(data, "Provider")
}

pub fn decode_guarantee(data: &[u8]) -> Result<GuaranteeAccount> {
    decode(data, "Guarantee")
}

pub fn decode_claim(data: &[u8]) -> Result<ClaimAccount> {
    decode(data, "Claim")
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_anchor_provider_and_guarantee_layouts() {
        let provider = ProviderAccount {
            authority: Pubkey::new_unique(),
            settlement_authority: Pubkey::new_unique(),
            active: true,
            guarantees_created: 3,
            bump: 42,
        };
        let mut provider_data = account_discriminator("Provider").to_vec();
        provider_data.extend(borsh::to_vec(&provider).unwrap());
        assert_eq!(decode_provider(&provider_data).unwrap(), provider);

        let guarantee = GuaranteeAccount {
            provider: provider.authority,
            beneficiary: Pubkey::new_unique(),
            id: 9,
            amount: 500_000,
            expires_at: 1_900_000_000,
            collateral: 500_000,
            mint: Pubkey::new_unique(),
            token_program: Pubkey::new_unique(),
            state: GuaranteeState::Active,
            guarantee_bump: 43,
            vault_bump: 44,
            claim_bump: 45,
        };
        let mut guarantee_data = account_discriminator("Guarantee").to_vec();
        guarantee_data.extend(borsh::to_vec(&guarantee).unwrap());
        assert_eq!(decode_guarantee(&guarantee_data).unwrap(), guarantee);

        let claim = ClaimAccount {
            guarantee: Pubkey::new_unique(),
            attester: Pubkey::new_unique(),
            outcome: AttestationOutcome::Breached,
            evidence_hash: [7; 32],
            observed_at: 1_900_000_000,
            state: ClaimState::Evidence,
            bump: 46,
        };
        let mut claim_data = account_discriminator("Claim").to_vec();
        claim_data.extend(borsh::to_vec(&claim).unwrap());
        assert_eq!(decode_claim(&claim_data).unwrap(), claim);
    }

    #[test]
    fn rejects_a_wrong_account_discriminator() {
        let mut data = account_discriminator("Provider").to_vec();
        data[0] ^= 0xff;
        assert!(decode_provider(&data).is_err());
    }
}
