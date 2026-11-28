use crate::{
    constants::{CLAIM_SEED, GUARANTEE_SEED, PROVIDER_SEED, VAULT_SEED},
    errors::PactlineError,
    events::GuaranteeCreated,
    state::{Guarantee, GuaranteeState, Provider},
};
use anchor_lang::prelude::*;
use anchor_lang::system_program::{create_account, CreateAccount};

#[derive(Accounts)]
pub struct CreateGuarantee<'info> {
    #[account(mut)]
    pub provider_authority: Signer<'info>,
    #[account(
        init_if_needed,
        seeds = [PROVIDER_SEED, provider_authority.key().as_ref()],
        bump,
        payer = provider_authority,
        space = Provider::LEN
    )]
    pub provider: Account<'info, Provider>,
    pub beneficiary: SystemAccount<'info>,
    #[account(mut)]
    pub guarantee: AccountInfo<'info>,
    #[account(mut)]
    pub vault: AccountInfo<'info>,
    pub system_program: Program<'info, System>,
}

pub fn create_guarantee(
    ctx: Context<CreateGuarantee>,
    guarantee_id: u64,
    amount: u64,
    expires_at: i64,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    if amount == 0 {
        return Err(PactlineError::InvalidAmount.into());
    }
    if expires_at <= now {
        return Err(PactlineError::InvalidExpiry.into());
    }

    let provider_authority = ctx.accounts.provider_authority.key();
    let beneficiary = ctx.accounts.beneficiary.key();
    let guarantee_id_bytes = guarantee_id.to_le_bytes();
    let guarantee_signer_seeds: &[&[u8]] = &[
        GUARANTEE_SEED,
        provider_authority.as_ref(),
        beneficiary.as_ref(),
        guarantee_id_bytes.as_ref(),
    ];
    let (guarantee_key, guarantee_bump) =
        Pubkey::find_program_address(guarantee_signer_seeds, ctx.program_id);
    require_keys_eq!(
        ctx.accounts.guarantee.key(),
        guarantee_key,
        PactlineError::InvalidPda
    );

    let (vault_key, vault_bump) =
        Pubkey::find_program_address(&[VAULT_SEED, guarantee_key.as_ref()], ctx.program_id);
    require_keys_eq!(
        ctx.accounts.vault.key(),
        vault_key,
        PactlineError::InvalidPda
    );

    let guarantee_signer_seeds: &[&[u8]] = &[
        GUARANTEE_SEED,
        provider_authority.as_ref(),
        beneficiary.as_ref(),
        guarantee_id_bytes.as_ref(),
        &[guarantee_bump],
    ];
    create_account(
        CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            CreateAccount {
                from: ctx.accounts.provider_authority.to_account_info(),
                to: ctx.accounts.guarantee.to_account_info(),
            },
            &[guarantee_signer_seeds],
        ),
        Rent::get()?.minimum_balance(0),
        Guarantee::LEN as u64,
        ctx.program_id,
    )?;

    let provider = &mut ctx.accounts.provider;
    provider.authority = provider_authority;
    provider.active = true;
    provider.bump = ctx.bumps.provider;
    provider.guarantees_created = provider
        .guarantees_created
        .checked_add(1)
        .ok_or(PactlineError::Overflow)?;

    let guarantee = Guarantee {
        provider: provider_authority,
        beneficiary,
        id: guarantee_id,
        amount,
        expires_at,
        collateral: 0,
        state: GuaranteeState::Pending,
        guarantee_bump,
        vault_bump,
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
    });
    Ok(())
}
