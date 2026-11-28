use crate::accounts::AttestationOutcome;
use borsh::{to_vec, BorshSerialize};
use pactline_errors::{PactlineError, Result};
use sha2::{Digest, Sha256};
use solana_instruction::{AccountMeta, Instruction};
use solana_pubkey::Pubkey;

#[derive(Debug, Clone, PartialEq, Eq, BorshSerialize)]
pub struct CreateGuaranteeArgs {
    pub guarantee_id: u64,
    pub amount: u64,
    pub expires_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshSerialize)]
pub struct FundCollateralArgs {
    pub amount: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, BorshSerialize)]
pub struct SubmitAttestationArgs {
    pub outcome: AttestationOutcome,
    pub evidence_hash: [u8; 32],
    pub observed_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PactlineInstruction {
    CreateGuarantee(CreateGuaranteeArgs),
    AcceptGuarantee,
    FundCollateral(FundCollateralArgs),
    SubmitAttestation(SubmitAttestationArgs),
    OpenClaim,
    ResolveClaim,
    WithdrawCollateral,
}

impl PactlineInstruction {
    pub fn encode(&self) -> Result<Vec<u8>> {
        match self {
            Self::CreateGuarantee(args) => encode("global:create_guarantee", args),
            Self::AcceptGuarantee => encode_empty("global:accept_guarantee"),
            Self::FundCollateral(args) => encode("global:fund_collateral", args),
            Self::SubmitAttestation(args) => encode("global:submit_attestation", args),
            Self::OpenClaim => encode_empty("global:open_claim"),
            Self::ResolveClaim => encode_empty("global:resolve_claim"),
            Self::WithdrawCollateral => encode_empty("global:withdraw_collateral"),
        }
    }

    pub fn to_instruction(
        &self,
        program_id: &Pubkey,
        accounts: &[AccountMeta],
    ) -> Result<Instruction> {
        Ok(Instruction {
            program_id: *program_id,
            accounts: accounts.to_vec(),
            data: self.encode()?,
        })
    }
}

pub fn instruction_discriminator(name: &str) -> [u8; 8] {
    let hash = Sha256::digest(format!("global:{name}").as_bytes());
    let mut discriminator = [0_u8; 8];
    discriminator.copy_from_slice(&hash[..8]);
    discriminator
}

fn encode<T: BorshSerialize>(name: &str, args: &T) -> Result<Vec<u8>> {
    let mut data = instruction_discriminator(name).to_vec();
    data.extend(to_vec(args).map_err(|error| PactlineError::InvalidValue {
        field: "instruction_data",
        message: error.to_string(),
    })?);
    Ok(data)
}

fn encode_empty(name: &str) -> Result<Vec<u8>> {
    Ok(instruction_discriminator(name).to_vec())
}
