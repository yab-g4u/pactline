use crate::{
    constants::CLAIM_SEED,
    errors::PactlineError,
    events::ExecutionAttested,
    state::{AttestationOutcome, Claim, ClaimState, Guarantee, GuaranteeState, Provider},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct AttestExecution<'info> {
    #[account(mut)]
    pub settlement_authority: Signer<'info>,
    #[account(
        has_one = settlement_authority,
        constraint = provider.active @ PactlineError::ProviderInactive
    )]
    pub provider: Account<'info, Provider>,
    #[account(
        mut,
        constraint = guarantee.provider == provider.authority @ PactlineError::Unauthorized,
        constraint = guarantee.state == GuaranteeState::Active @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(
        init,
        seeds = [CLAIM_SEED, guarantee.key().as_ref()],
        bump,
        payer = settlement_authority,
        space = Claim::LEN
    )]
    pub claim: Account<'info, Claim>,
    pub system_program: Program<'info, System>,
}

pub fn attest_execution(
    ctx: Context<AttestExecution>,
    outcome: AttestationOutcome,
    evidence_hash: [u8; 32],
    observed_at: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(evidence_hash != [0_u8; 32], PactlineError::InvalidEvidence);
    require!(
        observed_at > 0 && observed_at <= now && observed_at <= ctx.accounts.guarantee.expires_at,
        PactlineError::InvalidEvidenceTimestamp
    );

    let claim = &mut ctx.accounts.claim;
    claim.guarantee = ctx.accounts.guarantee.key();
    claim.attester = ctx.accounts.settlement_authority.key();
    claim.outcome = outcome;
    claim.evidence_hash = evidence_hash;
    claim.observed_at = observed_at;
    claim.state = ClaimState::Evidence;
    claim.bump = ctx.bumps.claim;

    emit!(ExecutionAttested {
        guarantee: claim.guarantee,
        attester: claim.attester,
        breached: outcome == AttestationOutcome::Breached,
        evidence_hash,
    });
    Ok(())
}
