use crate::{
    errors::PactlineError,
    events::ClaimOpened,
    state::{AttestationOutcome, Claim, ClaimState, Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct OpenClaim<'info> {
    pub beneficiary: Signer<'info>,
    #[account(
        mut,
        has_one = beneficiary,
        constraint = guarantee.state == GuaranteeState::Active @ PactlineError::InvalidGuaranteeState,
        constraint = guarantee.collateral >= guarantee.amount @ PactlineError::InsufficientCollateral
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(
        mut,
        has_one = guarantee,
        constraint = claim.state == ClaimState::Evidence @ PactlineError::InvalidClaimState,
        constraint = claim.outcome == AttestationOutcome::Breached @ PactlineError::InvalidClaimState
    )]
    pub claim: Account<'info, Claim>,
}

pub fn open_claim(ctx: Context<OpenClaim>) -> Result<()> {
    require!(
        Clock::get()?.unix_timestamp <= ctx.accounts.guarantee.expires_at,
        PactlineError::GuaranteeExpired
    );
    ctx.accounts.guarantee.state = GuaranteeState::Disputed;
    ctx.accounts.claim.state = ClaimState::Open;
    emit!(ClaimOpened {
        guarantee: ctx.accounts.guarantee.key(),
        claim: ctx.accounts.claim.key(),
        beneficiary: ctx.accounts.beneficiary.key(),
    });
    Ok(())
}
