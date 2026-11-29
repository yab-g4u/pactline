use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
#[allow(ambiguous_glob_reexports)]
pub use instructions::*;
pub mod state;
mod token_validation;

pub use errors::PactlineError;
pub use state::{AttestationOutcome, Claim, ClaimState, Guarantee, GuaranteeState, Provider};

declare_id!("64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4");

#[program]
pub mod pactline {
    use super::*;

    pub fn initialize_provider(
        ctx: Context<InitializeProvider>,
        settlement_authority: Pubkey,
    ) -> Result<()> {
        instructions::initialize_provider::initialize_provider(ctx, settlement_authority)
    }

    pub fn create_guarantee(
        ctx: Context<CreateGuarantee>,
        guarantee_id: u64,
        amount: u64,
        expires_at: i64,
    ) -> Result<()> {
        instructions::create_guarantee::create_guarantee(ctx, guarantee_id, amount, expires_at)
    }

    pub fn accept_guarantee(ctx: Context<AcceptGuarantee>) -> Result<()> {
        instructions::accept_guarantee::accept_guarantee(ctx)
    }

    pub fn fund_collateral(ctx: Context<FundCollateral>, amount: u64) -> Result<()> {
        instructions::fund_collateral::fund_collateral(ctx, amount)
    }

    pub fn attest_execution(
        ctx: Context<AttestExecution>,
        outcome: AttestationOutcome,
        evidence_hash: [u8; 32],
        observed_at: i64,
    ) -> Result<()> {
        instructions::attest_execution::attest_execution(ctx, outcome, evidence_hash, observed_at)
    }

    pub fn open_claim(ctx: Context<OpenClaim>) -> Result<()> {
        instructions::open_claim::open_claim(ctx)
    }

    pub fn resolve_claim(ctx: Context<ResolveClaim>) -> Result<()> {
        instructions::resolve_claim::resolve_claim(ctx)
    }

    pub fn withdraw_collateral(ctx: Context<WithdrawCollateral>) -> Result<()> {
        instructions::withdraw_collateral::withdraw_collateral(ctx)
    }
}
