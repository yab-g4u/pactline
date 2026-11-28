use crate::{
    constants::CLAIM_SEED,
    errors::PactlineError,
    events::AttestationSubmitted,
    state::{AttestationOutcome, Claim, ClaimState, Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct SubmitAttestation<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,
    #[account(
        mut,
        has_one = provider,
        constraint = guarantee.state == GuaranteeState::Active @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(
        init,
        seeds = [CLAIM_SEED, guarantee.key().as_ref()],
        bump,
        payer = provider,
        space = Claim::LEN
    )]
    pub claim: Account<'info, Claim>,
    pub system_program: Program<'info, System>,
}

pub fn submit_attestation(
    ctx: Context<SubmitAttestation>,
    outcome: AttestationOutcome,
    evidence_hash: [u8; 32],
    observed_at: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    if evidence_hash == [0_u8; 32] {
        return Err(PactlineError::InvalidEvidence.into());
    }
    if observed_at > now {
        return Err(PactlineError::InvalidEvidenceTimestamp.into());
    }

    let claim = &mut ctx.accounts.claim;
    claim.guarantee = ctx.accounts.guarantee.key();
    claim.attester = ctx.accounts.provider.key();
    claim.outcome = outcome;
    claim.evidence_hash = evidence_hash;
    claim.observed_at = observed_at;
    claim.state = ClaimState::Evidence;
    claim.bump = ctx.bumps.claim;

    emit!(AttestationSubmitted {
        guarantee: claim.guarantee,
        attester: claim.attester,
        breached: outcome == AttestationOutcome::Breached,
        evidence_hash,
    });
    Ok(())
}
