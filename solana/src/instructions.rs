use crate::{
    accounts::AttestationOutcome,
    pda::{
        associated_token_address, claim_pda, guarantee_pda, provider_pda, vault_pda,
        vault_token_address, ASSOCIATED_TOKEN_PROGRAM_ID, RENT_SYSVAR_ID, SPL_TOKEN_PROGRAM_ID,
        SYSTEM_PROGRAM_ID,
    },
};
use borsh::{to_vec, BorshSerialize};
use pactline_config::PactlineConfig;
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
pub struct AttestExecutionArgs {
    pub outcome: AttestationOutcome,
    pub evidence_hash: [u8; 32],
    pub observed_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PactlineInstruction {
    InitializeProvider(Pubkey),
    CreateGuarantee(CreateGuaranteeArgs),
    AcceptGuarantee,
    FundCollateral(FundCollateralArgs),
    AttestExecution(AttestExecutionArgs),
    OpenClaim,
    ResolveClaim,
    WithdrawCollateral,
}

impl PactlineInstruction {
    pub fn encode(&self) -> Result<Vec<u8>> {
        match self {
            Self::InitializeProvider(authority) => encode("initialize_provider", authority),
            Self::CreateGuarantee(args) => encode("create_guarantee", args),
            Self::AcceptGuarantee => encode_empty("accept_guarantee"),
            Self::FundCollateral(args) => encode("fund_collateral", args),
            Self::AttestExecution(args) => encode("attest_execution", args),
            Self::OpenClaim => encode_empty("open_claim"),
            Self::ResolveClaim => encode_empty("resolve_claim"),
            Self::WithdrawCollateral => encode_empty("withdraw_collateral"),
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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PactlineProgram {
    program_id: Pubkey,
    usdc_mint: Pubkey,
    token_program: Pubkey,
}

impl PactlineProgram {
    pub fn new(program_id: Pubkey, usdc_mint: Pubkey, token_program: Pubkey) -> Result<Self> {
        if program_id == Pubkey::default()
            || usdc_mint == Pubkey::default()
            || token_program == Pubkey::default()
        {
            return Err(PactlineError::Configuration {
                key: "PACTLINE_PROGRAM_ID".to_owned(),
                message: "program, mint, and token program must not be default public keys"
                    .to_owned(),
            });
        }
        if token_program != SPL_TOKEN_PROGRAM_ID {
            return Err(PactlineError::Configuration {
                key: "PACTLINE_TOKEN_PROGRAM".to_owned(),
                message: "Pactline currently supports the classic SPL Token program only"
                    .to_owned(),
            });
        }
        Ok(Self {
            program_id,
            usdc_mint,
            token_program,
        })
    }

    pub fn from_config(config: &PactlineConfig) -> Result<Self> {
        config.validate()?;
        Self::new(
            parse_pubkey("PACTLINE_PROGRAM_ID", &config.program_id)?,
            parse_pubkey("PACTLINE_USDC_MINT", &config.usdc_mint)?,
            parse_pubkey("PACTLINE_TOKEN_PROGRAM", &config.token_program)?,
        )
    }

    pub const fn program_id(&self) -> &Pubkey {
        &self.program_id
    }

    pub const fn usdc_mint(&self) -> &Pubkey {
        &self.usdc_mint
    }

    pub const fn token_program(&self) -> &Pubkey {
        &self.token_program
    }

    pub fn initialize_provider(
        &self,
        provider_authority: &Pubkey,
        settlement_authority: &Pubkey,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::InitializeProvider(*settlement_authority),
            vec![
                AccountMeta::new(*provider_authority, true),
                AccountMeta::new(
                    provider_pda(&self.program_id, provider_authority).address,
                    false,
                ),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
            ],
        )
    }

    pub fn create_guarantee(
        &self,
        provider_authority: &Pubkey,
        beneficiary: &Pubkey,
        args: CreateGuaranteeArgs,
    ) -> Result<Instruction> {
        let provider = provider_pda(&self.program_id, provider_authority).address;
        let guarantee = guarantee_pda(
            &self.program_id,
            provider_authority,
            beneficiary,
            args.guarantee_id,
        )
        .address;
        self.build(
            PactlineInstruction::CreateGuarantee(args),
            vec![
                AccountMeta::new(*provider_authority, true),
                AccountMeta::new(provider, false),
                AccountMeta::new_readonly(*beneficiary, false),
                AccountMeta::new(guarantee, false),
                AccountMeta::new_readonly(vault_pda(&self.program_id, &guarantee).address, false),
                AccountMeta::new_readonly(self.usdc_mint, false),
                AccountMeta::new_readonly(self.token_program, false),
                AccountMeta::new_readonly(ASSOCIATED_TOKEN_PROGRAM_ID, false),
                AccountMeta::new(
                    vault_token_address(
                        &self.program_id,
                        &guarantee,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
                AccountMeta::new_readonly(RENT_SYSVAR_ID, false),
            ],
        )
    }

    pub fn accept_guarantee(
        &self,
        beneficiary: &Pubkey,
        guarantee: &Pubkey,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::AcceptGuarantee,
            vec![
                AccountMeta::new_readonly(*beneficiary, true),
                AccountMeta::new(*guarantee, false),
            ],
        )
    }

    pub fn fund_collateral(
        &self,
        provider_authority: &Pubkey,
        guarantee: &Pubkey,
        amount: u64,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::FundCollateral(FundCollateralArgs { amount }),
            vec![
                AccountMeta::new(*provider_authority, true),
                AccountMeta::new_readonly(
                    provider_pda(&self.program_id, provider_authority).address,
                    false,
                ),
                AccountMeta::new(*guarantee, false),
                AccountMeta::new_readonly(vault_pda(&self.program_id, guarantee).address, false),
                AccountMeta::new_readonly(self.usdc_mint, false),
                AccountMeta::new_readonly(self.token_program, false),
                AccountMeta::new_readonly(ASSOCIATED_TOKEN_PROGRAM_ID, false),
                AccountMeta::new(
                    associated_token_address(
                        provider_authority,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new(
                    vault_token_address(
                        &self.program_id,
                        guarantee,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
                AccountMeta::new_readonly(RENT_SYSVAR_ID, false),
            ],
        )
    }

    pub fn attest_execution(
        &self,
        provider_authority: &Pubkey,
        settlement_authority: &Pubkey,
        guarantee: &Pubkey,
        args: AttestExecutionArgs,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::AttestExecution(args),
            vec![
                AccountMeta::new(*settlement_authority, true),
                AccountMeta::new_readonly(
                    provider_pda(&self.program_id, provider_authority).address,
                    false,
                ),
                AccountMeta::new_readonly(*guarantee, false),
                AccountMeta::new(claim_pda(&self.program_id, guarantee).address, false),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
            ],
        )
    }

    pub fn open_claim(&self, beneficiary: &Pubkey, guarantee: &Pubkey) -> Result<Instruction> {
        self.build(
            PactlineInstruction::OpenClaim,
            vec![
                AccountMeta::new_readonly(*beneficiary, true),
                AccountMeta::new(*guarantee, false),
                AccountMeta::new(claim_pda(&self.program_id, guarantee).address, false),
            ],
        )
    }

    pub fn resolve_claim(
        &self,
        provider_authority: &Pubkey,
        settlement_authority: &Pubkey,
        guarantee: &Pubkey,
        beneficiary: &Pubkey,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::ResolveClaim,
            vec![
                AccountMeta::new(*settlement_authority, true),
                AccountMeta::new_readonly(
                    provider_pda(&self.program_id, provider_authority).address,
                    false,
                ),
                AccountMeta::new(*guarantee, false),
                AccountMeta::new(claim_pda(&self.program_id, guarantee).address, false),
                AccountMeta::new_readonly(*beneficiary, false),
                AccountMeta::new_readonly(vault_pda(&self.program_id, guarantee).address, false),
                AccountMeta::new_readonly(self.usdc_mint, false),
                AccountMeta::new_readonly(self.token_program, false),
                AccountMeta::new_readonly(ASSOCIATED_TOKEN_PROGRAM_ID, false),
                AccountMeta::new(
                    associated_token_address(beneficiary, &self.usdc_mint, &self.token_program),
                    false,
                ),
                AccountMeta::new(
                    vault_token_address(
                        &self.program_id,
                        guarantee,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
                AccountMeta::new_readonly(RENT_SYSVAR_ID, false),
            ],
        )
    }

    pub fn withdraw_collateral(
        &self,
        provider_authority: &Pubkey,
        guarantee: &Pubkey,
    ) -> Result<Instruction> {
        self.build(
            PactlineInstruction::WithdrawCollateral,
            vec![
                AccountMeta::new(*provider_authority, true),
                AccountMeta::new_readonly(
                    provider_pda(&self.program_id, provider_authority).address,
                    false,
                ),
                AccountMeta::new(*guarantee, false),
                AccountMeta::new_readonly(vault_pda(&self.program_id, guarantee).address, false),
                AccountMeta::new_readonly(self.usdc_mint, false),
                AccountMeta::new_readonly(self.token_program, false),
                AccountMeta::new_readonly(ASSOCIATED_TOKEN_PROGRAM_ID, false),
                AccountMeta::new(
                    associated_token_address(
                        provider_authority,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new(
                    vault_token_address(
                        &self.program_id,
                        guarantee,
                        &self.usdc_mint,
                        &self.token_program,
                    ),
                    false,
                ),
                AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
                AccountMeta::new_readonly(RENT_SYSVAR_ID, false),
            ],
        )
    }

    fn build(
        &self,
        instruction: PactlineInstruction,
        accounts: Vec<AccountMeta>,
    ) -> Result<Instruction> {
        instruction.to_instruction(&self.program_id, &accounts)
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

fn parse_pubkey(key: &str, value: &str) -> Result<Pubkey> {
    value
        .parse::<Pubkey>()
        .map_err(|error| PactlineError::Configuration {
            key: key.to_owned(),
            message: error.to_string(),
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unsupported_token_programs() {
        let result = PactlineProgram::new(
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        );
        assert!(matches!(result, Err(PactlineError::Configuration { .. })));
    }

    #[test]
    fn builds_anchor_compatible_create_guarantee_accounts() {
        let program = PactlineProgram::new(
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            SPL_TOKEN_PROGRAM_ID,
        )
        .unwrap();
        let authority = Pubkey::new_unique();
        let beneficiary = Pubkey::new_unique();
        let args = CreateGuaranteeArgs {
            guarantee_id: 7,
            amount: 500_000,
            expires_at: 1_900_000_000,
        };
        let guarantee = guarantee_pda(
            program.program_id(),
            &authority,
            &beneficiary,
            args.guarantee_id,
        )
        .address;
        let vault = vault_token_address(
            program.program_id(),
            &guarantee,
            program.usdc_mint(),
            program.token_program(),
        );
        let instruction = program
            .create_guarantee(&authority, &beneficiary, args)
            .unwrap();

        assert_eq!(instruction.program_id, *program.program_id());
        assert_eq!(instruction.accounts.len(), 11);
        assert!(instruction.accounts[0].is_signer);
        assert!(instruction.accounts[0].is_writable);
        assert!(!instruction.accounts[1].is_signer);
        assert!(instruction.accounts[1].is_writable);
        assert_eq!(instruction.accounts[2].pubkey, beneficiary);
        assert!(!instruction.accounts[2].is_signer);
        assert!(!instruction.accounts[2].is_writable);
        assert_eq!(instruction.accounts[3].pubkey, guarantee);
        assert!(!instruction.accounts[3].is_signer);
        assert!(instruction.accounts[3].is_writable);
        assert_eq!(instruction.accounts[8].pubkey, vault);
        assert!(!instruction.accounts[8].is_signer);
        assert!(instruction.accounts[8].is_writable);
        assert_eq!(
            &instruction.data[..8],
            instruction_discriminator("create_guarantee")
        );
    }

    #[test]
    fn attestation_does_not_mark_the_guarantee_writable() {
        let program = PactlineProgram::new(
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            SPL_TOKEN_PROGRAM_ID,
        )
        .unwrap();
        let authority = Pubkey::new_unique();
        let settlement_authority = Pubkey::new_unique();
        let guarantee = Pubkey::new_unique();
        let instruction = program
            .attest_execution(
                &authority,
                &settlement_authority,
                &guarantee,
                AttestExecutionArgs {
                    outcome: AttestationOutcome::Passed,
                    evidence_hash: [1; 32],
                    observed_at: 1_900_000_000,
                },
            )
            .unwrap();

        assert!(instruction.accounts[0].is_signer);
        assert_eq!(instruction.accounts[2].pubkey, guarantee);
        assert!(!instruction.accounts[2].is_signer);
        assert!(!instruction.accounts[2].is_writable);
        assert!(!instruction.accounts[3].is_signer);
        assert!(instruction.accounts[3].is_writable);
        assert_eq!(
            &instruction.data[..8],
            instruction_discriminator("attest_execution")
        );
    }
}
