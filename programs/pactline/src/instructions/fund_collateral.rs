use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::CollateralFunded,
    state::{Guarantee, GuaranteeState, Provider},
    token_validation,
};
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, Token, TokenAccount},
};

#[derive(Accounts)]
pub struct FundCollateral<'info> {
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
        constraint = matches!(guarantee.state, GuaranteeState::Pending | GuaranteeState::Active) @ PactlineError::InvalidGuaranteeState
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

pub fn fund_collateral(ctx: Context<FundCollateral>, amount: u64) -> Result<()> {
    require!(amount > 0, PactlineError::InvalidAmount);
    require!(
        Clock::get()?.unix_timestamp <= ctx.accounts.guarantee.expires_at,
        PactlineError::GuaranteeExpired
    );
    let total = ctx
        .accounts
        .guarantee
        .collateral
        .checked_add(amount)
        .ok_or(PactlineError::Overflow)?;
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
    require!(
        vault.amount >= ctx.accounts.guarantee.collateral,
        PactlineError::CollateralMismatch
    );

    token::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            token::TransferChecked {
                from: ctx.accounts.provider_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.provider_authority.to_account_info(),
            },
        ),
        amount,
        decimals,
    )?;

    ctx.accounts.guarantee.collateral = total;
    emit!(CollateralFunded {
        guarantee: ctx.accounts.guarantee.key(),
        amount,
        total_collateral: total,
    });
    Ok(())
}
