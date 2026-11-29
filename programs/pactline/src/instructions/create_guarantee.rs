use crate::{
    constants::{CLAIM_SEED, GUARANTEE_SEED, VAULT_SEED},
    errors::PactlineError,
    events::GuaranteeCreated,
    state::{Guarantee, GuaranteeState, Provider},
    token_validation,
};
use anchor_lang::prelude::*;
use anchor_lang::system_program::{create_account, CreateAccount};
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

#[derive(Accounts)]
pub struct CreateGuarantee<'info> {
    #[account(mut)]
    pub provider_authority: Signer<'info>,
    #[account(
        mut,
        constraint = provider.authority == provider_authority.key() @ PactlineError::Unauthorized,
        constraint = provider.active @ PactlineError::ProviderInactive
    )]
    pub provider: Account<'info, Provider>,
    pub beneficiary: SystemAccount<'info>,
    /// CHECK: Validated and initialized via CPI in the handler with guarantee seeds.
    #[account(mut)]
    pub guarantee: AccountInfo<'info>,
    /// CHECK: PDA authority for the token vault, validated via seeds.
    #[account(seeds = [VAULT_SEED, guarantee.key().as_ref()], bump)]
    pub vault_authority: AccountInfo<'info>,
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    #[account(
        init_if_needed,
        payer = provider_authority,
        associated_token::mint = mint,
        associated_token::authority = vault_authority,
        associated_token::token_program = token_program
    )]
    pub vault: Account<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn create_guarantee(
    ctx: Context<CreateGuarantee>,
    guarantee_id: u64,
    amount: u64,
    expires_at: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    require!(amount > 0, PactlineError::InvalidAmount);
    require!(expires_at > now, PactlineError::InvalidExpiry);
    token_validation::validate_mint(
        &ctx.accounts.mint.to_account_info(),
        &ctx.accounts.token_program.to_account_info(),
    )?;

    let provider_authority = ctx.accounts.provider_authority.key();
    let beneficiary = ctx.accounts.beneficiary.key();
    let id_bytes = guarantee_id.to_le_bytes();
    let seeds: &[&[u8]] = &[
        GUARANTEE_SEED,
        provider_authority.as_ref(),
        beneficiary.as_ref(),
        id_bytes.as_ref(),
    ];
    let (guarantee_key, guarantee_bump) = Pubkey::find_program_address(seeds, ctx.program_id);
    require_keys_eq!(
        ctx.accounts.guarantee.key(),
        guarantee_key,
        PactlineError::InvalidPda
    );
    let (vault_key, _) =
        Pubkey::find_program_address(&[VAULT_SEED, guarantee_key.as_ref()], ctx.program_id);
    require_keys_eq!(
        ctx.accounts.vault.key(),
        vault_key,
        PactlineError::InvalidPda
    );

    ctx.accounts.provider.guarantees_created = ctx
        .accounts
        .provider
        .guarantees_created
        .checked_add(1)
        .ok_or(PactlineError::Overflow)?;

    let signer_seeds: &[&[u8]] = &[
        GUARANTEE_SEED,
        provider_authority.as_ref(),
        beneficiary.as_ref(),
        id_bytes.as_ref(),
        &[guarantee_bump],
    ];
    create_account(
        CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            CreateAccount {
                from: ctx.accounts.provider_authority.to_account_info(),
                to: ctx.accounts.guarantee.to_account_info(),
            },
            &[signer_seeds],
        ),
        Rent::get()?.minimum_balance(Guarantee::LEN),
        Guarantee::LEN as u64,
        ctx.program_id,
    )?;

    let guarantee = Guarantee {
        provider: provider_authority,
        beneficiary,
        id: guarantee_id,
        amount,
        expires_at,
        collateral: 0,
        mint: ctx.accounts.mint.key(),
        token_program: ctx.accounts.token_program.key(),
        state: GuaranteeState::Pending,
        guarantee_bump,
        vault_bump: ctx.bumps.vault_authority,
        claim_bump: Pubkey::find_program_address(
            &[CLAIM_SEED, guarantee_key.as_ref()],
            ctx.program_id,
        )
        .1,
    };
    {
        let mut data = ctx.accounts.guarantee.try_borrow_mut_data()?;
        let mut writer = std::io::Cursor::new(&mut data[..]);
        guarantee.try_serialize(&mut writer)?;
    }

    emit!(GuaranteeCreated {
        guarantee: guarantee_key,
        provider: guarantee.provider,
        beneficiary: guarantee.beneficiary,
        guarantee_id,
        amount,
        expires_at,
        mint: guarantee.mint,
    });
    Ok(())
}
