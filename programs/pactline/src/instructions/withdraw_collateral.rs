use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::CollateralWithdrawn,
    state::{Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

#[derive(Accounts)]
pub struct WithdrawCollateral<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,
    #[account(
        mut,
        has_one = provider,
        constraint = matches!(guarantee.state, GuaranteeState::Active | GuaranteeState::Settled) @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(mut, seeds = [VAULT_SEED, guarantee.key().as_ref()], bump = guarantee.vault_bump)]
    pub vault: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

pub fn withdraw_collateral(ctx: Context<WithdrawCollateral>) -> Result<()> {
    if ctx.accounts.guarantee.state == GuaranteeState::Active
        && Clock::get()?.unix_timestamp < ctx.accounts.guarantee.expires_at
    {
        return Err(PactlineError::WithdrawalTooEarly.into());
    }

    let amount = ctx.accounts.vault.lamports();
    if amount > 0 {
        let guarantee_key = ctx.accounts.guarantee.key();
        let vault_bump = [ctx.accounts.guarantee.vault_bump];
        let signer_seeds: &[&[u8]] = &[VAULT_SEED, guarantee_key.as_ref(), vault_bump.as_ref()];
        transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.provider.to_account_info(),
                },
                &[signer_seeds],
            ),
            amount,
        )?;
    }

    ctx.accounts.guarantee.collateral = 0;
    if ctx.accounts.guarantee.state != GuaranteeState::Settled {
        ctx.accounts.guarantee.state = GuaranteeState::Closed;
    }
    emit!(CollateralWithdrawn {
        guarantee: ctx.accounts.guarantee.key(),
        amount,
    });
    Ok(())
}
