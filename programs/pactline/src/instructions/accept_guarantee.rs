use crate::{
    errors::PactlineError,
    events::GuaranteeAccepted,
    state::{Guarantee, GuaranteeState},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct AcceptGuarantee<'info> {
    pub beneficiary: Signer<'info>,
    #[account(
        mut,
        has_one = beneficiary,
        constraint = guarantee.state == GuaranteeState::Pending @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
}

pub fn accept_guarantee(ctx: Context<AcceptGuarantee>) -> Result<()> {
    require!(
        Clock::get()?.unix_timestamp <= ctx.accounts.guarantee.expires_at,
        PactlineError::GuaranteeExpired
    );
    ctx.accounts.guarantee.state = GuaranteeState::Active;
    emit!(GuaranteeAccepted {
        guarantee: ctx.accounts.guarantee.key(),
        beneficiary: ctx.accounts.beneficiary.key(),
    });
    Ok(())
}
