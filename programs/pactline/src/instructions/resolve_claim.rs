use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::ClaimResolved,
    state::{Claim, ClaimState, Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

#[derive(Accounts)]
pub struct ResolveClaim<'info> {
    pub provider: Signer<'info>,
    #[account(
        mut,
        has_one = provider,
        constraint = guarantee.state == GuaranteeState::Disputed @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(
        mut,
        has_one = guarantee,
        constraint = claim.state == ClaimState::Open @ PactlineError::InvalidClaimState
    )]
    pub claim: Account<'info, Claim>,
    #[account(mut, seeds = [VAULT_SEED, guarantee.key().as_ref()], bump = guarantee.vault_bump)]
    pub vault: AccountInfo<'info>,
    #[account(mut, constraint = beneficiary.key() == guarantee.beneficiary)]
    pub beneficiary: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

pub fn resolve_claim(ctx: Context<ResolveClaim>) -> Result<()> {
    let payout = ctx.accounts.guarantee.payout_amount();
    if payout == 0 {
        return Err(PactlineError::InsufficientCollateral.into());
    }

    let guarantee_key = ctx.accounts.guarantee.key();
    let vault_bump = [ctx.accounts.guarantee.vault_bump];
    let signer_seeds: &[&[u8]] = &[VAULT_SEED, guarantee_key.as_ref(), vault_bump.as_ref()];
    transfer(
        CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.beneficiary.to_account_info(),
            },
            &[signer_seeds],
        ),
        payout,
    )?;

    ctx.accounts.guarantee.collateral = ctx
        .accounts
        .guarantee
        .collateral
        .checked_sub(payout)
        .ok_or(PactlineError::Overflow)?;
    ctx.accounts.guarantee.state = GuaranteeState::Settled;
    ctx.accounts.claim.state = ClaimState::Resolved;
    emit!(ClaimResolved {
        guarantee: guarantee_key,
        claim: ctx.accounts.claim.key(),
        payout,
    });
    Ok(())
}
