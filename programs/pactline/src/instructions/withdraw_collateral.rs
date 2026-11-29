use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::CollateralWithdrawn,
    state::{Guarantee, GuaranteeState, Provider},
    token_validation,
};
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, Token, TokenAccount},
};

#[derive(Accounts)]
pub struct WithdrawCollateral<'info> {
    #[account(mut)]
    pub provider_authority: Signer<'info>,
    #[account(
        mut,
        constraint = provider.authority == provider_authority.key() @ PactlineError::Unauthorized,
        constraint = provider.active @ PactlineError::ProviderInactive
    )]
    pub provider: Account<'info, Provider>,
    #[account(
        mut,
        constraint = guarantee.provider == provider.authority @ PactlineError::Unauthorized,
        constraint = matches!(guarantee.state, GuaranteeState::Active | GuaranteeState::Settled) @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    /// CHECK: PDA authority for the token vault, validated via seeds.
    #[account(
        seeds = [VAULT_SEED, guarantee.key().as_ref()],
        bump = guarantee.vault_bump
    )]
    pub vault_authority: AccountInfo<'info>,
    #[account(constraint = mint.key() == guarantee.mint @ PactlineError::InvalidMint)]
    pub mint: Account<'info, Mint>,
    #[account(
        constraint = token_program.key() == guarantee.token_program @ PactlineError::InvalidTokenProgram
    )]
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    #[account(
        init_if_needed,
        payer = provider_authority,
        associated_token::mint = mint,
        associated_token::authority = provider_authority,
        associated_token::token_program = token_program
    )]
    pub provider_token: Account<'info, TokenAccount>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = vault_authority,
        associated_token::token_program = token_program
    )]
    pub vault: Account<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn withdraw_collateral(ctx: Context<WithdrawCollateral>) -> Result<()> {
    if ctx.accounts.guarantee.state == GuaranteeState::Active
        && Clock::get()?.unix_timestamp < ctx.accounts.guarantee.expires_at
    {
        return Err(PactlineError::WithdrawalTooEarly.into());
    }
    let amount = ctx.accounts.guarantee.collateral;
    require!(amount > 0, PactlineError::InvalidAmount);
    let decimals = token_validation::validate_mint(
        &ctx.accounts.mint.to_account_info(),
        &ctx.accounts.token_program.to_account_info(),
    )?;
    let vault = token_validation::validate_vault(
        &ctx.accounts.vault.to_account_info(),
        &ctx.accounts.guarantee.mint,
        &ctx.accounts.vault_authority.key(),
        &ctx.accounts.guarantee.token_program,
    )?;
    require!(vault.amount >= amount, PactlineError::CollateralMismatch);

    let guarantee_key = ctx.accounts.guarantee.key();
    let vault_bump = [ctx.accounts.guarantee.vault_bump];
    let signer_seeds: &[&[u8]] = &[VAULT_SEED, guarantee_key.as_ref(), vault_bump.as_ref()];
    token::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            token::TransferChecked {
                from: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.provider_token.to_account_info(),
                authority: ctx.accounts.vault_authority.to_account_info(),
            },
            &[signer_seeds],
        ),
        amount,
        decimals,
    )?;

    ctx.accounts.guarantee.collateral = 0;
    if ctx.accounts.guarantee.state == GuaranteeState::Active {
        ctx.accounts.guarantee.state = GuaranteeState::Closed;
    }
    emit!(CollateralWithdrawn {
        guarantee: guarantee_key,
        amount,
    });
    Ok(())
}
