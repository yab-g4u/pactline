use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
#[allow(ambiguous_glob_reexports)]
pub use instructions::*;
pub mod state;

pub use errors::PactlineError;
pub use state::{AttestationOutcome, Claim, ClaimState, Guarantee, GuaranteeState, Provider};

declare_id!("Dg42FaYucSxxac1FPgTUAfTbphwf5k59JbZ4QPgZdzTF");

#[program]
pub mod pactline {
    use super::*;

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

    pub fn submit_attestation(
        ctx: Context<SubmitAttestation>,
        outcome: AttestationOutcome,
        evidence_hash: [u8; 32],
        observed_at: i64,
    ) -> Result<()> {
        instructions::submit_attestation::submit_attestation(
            ctx,
            outcome,
            evidence_hash,
            observed_at,
        )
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
