use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::CollateralFunded,
    state::{Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

#[derive(Accounts)]
pub struct FundCollateral<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,
    #[account(
        mut,
        has_one = provider,
        constraint = matches!(guarantee.state, GuaranteeState::Pending | GuaranteeState::Active) @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(mut, seeds = [VAULT_SEED, guarantee.key().as_ref()], bump = guarantee.vault_bump)]
    pub vault: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

pub fn fund_collateral(ctx: Context<FundCollateral>, amount: u64) -> Result<()> {
    if amount == 0 {
        return Err(PactlineError::InvalidAmount.into());
    }
    let total = ctx
        .accounts
        .guarantee
        .collateral
        .checked_add(amount)
        .ok_or(PactlineError::Overflow)?;

    transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            Transfer {
                from: ctx.accounts.provider.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
            },
        ),
        amount,
    )?;
    ctx.accounts.guarantee.collateral = total;
    emit!(CollateralFunded {
        guarantee: ctx.accounts.guarantee.key(),
        amount,
        total_collateral: total,
    });
    Ok(())
}
