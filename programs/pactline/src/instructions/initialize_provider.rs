use crate::{
    constants::PROVIDER_SEED, errors::PactlineError, events::ProviderRegistered, state::Provider,
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct InitializeProvider<'info> {
    #[account(mut)]
    pub provider_authority: Signer<'info>,
    #[account(
        init,
        seeds = [PROVIDER_SEED, provider_authority.key().as_ref()],
        bump,
        payer = provider_authority,
        space = Provider::LEN
    )]
    pub provider: Account<'info, Provider>,
    pub system_program: Program<'info, System>,
}

pub fn initialize_provider(
    ctx: Context<InitializeProvider>,
    settlement_authority: Pubkey,
) -> Result<()> {
    require_keys_neq!(
        settlement_authority,
        Pubkey::default(),
        PactlineError::Unauthorized
    );
    let provider = &mut ctx.accounts.provider;
    provider.authority = ctx.accounts.provider_authority.key();
    provider.settlement_authority = settlement_authority;
    provider.active = true;
    provider.guarantees_created = 0;
    provider.bump = ctx.bumps.provider;

    emit!(ProviderRegistered {
        provider: provider.key(),
        authority: provider.authority,
        settlement_authority,
    });
    Ok(())
}
