use crate::{
    constants::VAULT_SEED,
    errors::PactlineError,
    events::ClaimResolved,
    state::{Claim, ClaimState, Guarantee, GuaranteeState, Provider},
    token_validation,
};
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, Token, TokenAccount},
};

#[derive(Accounts)]
pub struct ResolveClaim<'info> {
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
        constraint = guarantee.state == GuaranteeState::Disputed @ PactlineError::InvalidGuaranteeState
    )]
    pub guarantee: Account<'info, Guarantee>,
    #[account(
        mut,
        has_one = guarantee,
        constraint = claim.state == ClaimState::Open @ PactlineError::InvalidClaimState
    )]
    pub claim: Account<'info, Claim>,
    /// CHECK: Beneficiary account receiving claim settlement, validated by constraint.
    #[account(constraint = beneficiary.key() == guarantee.beneficiary @ PactlineError::Unauthorized)]
    pub beneficiary: AccountInfo<'info>,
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
        payer = settlement_authority,
        associated_token::mint = mint,
        associated_token::authority = beneficiary,
        associated_token::token_program = token_program
    )]
    pub beneficiary_token: Account<'info, TokenAccount>,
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

pub fn resolve_claim(ctx: Context<ResolveClaim>) -> Result<()> {
    let payout = ctx.accounts.guarantee.payout_amount();
    require!(payout > 0, PactlineError::InsufficientCollateral);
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
        vault.amount >= ctx.accounts.guarantee.collateral
            && ctx.accounts.guarantee.collateral >= payout,
        PactlineError::CollateralMismatch
    );

    let guarantee_key = ctx.accounts.guarantee.key();
    let vault_bump = [ctx.accounts.guarantee.vault_bump];
    let signer_seeds: &[&[u8]] = &[VAULT_SEED, guarantee_key.as_ref(), vault_bump.as_ref()];
    token::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            token::TransferChecked {
                from: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.beneficiary_token.to_account_info(),
                authority: ctx.accounts.vault_authority.to_account_info(),
            },
            &[signer_seeds],
        ),
        payout,
        decimals,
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
