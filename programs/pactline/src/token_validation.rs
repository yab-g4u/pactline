use crate::{constants::USDC_DECIMALS, errors::PactlineError};
use anchor_lang::{prelude::*, solana_program::program_pack::Pack};
use anchor_spl::token::spl_token;

pub fn validate_mint(mint: &AccountInfo, token_program: &AccountInfo) -> Result<u8> {
    require!(
        token_program.executable && *mint.owner == token_program.key(),
        PactlineError::InvalidTokenProgram
    );
    let state = spl_token::state::Mint::unpack(&mint.try_borrow_data()?)
        .map_err(|_| PactlineError::InvalidMint)?;
    require!(state.decimals == USDC_DECIMALS, PactlineError::InvalidMint);
    Ok(state.decimals)
}

pub fn validate_vault(
    vault: &AccountInfo,
    mint: &Pubkey,
    authority: &Pubkey,
    token_program: &Pubkey,
) -> Result<spl_token::state::Account> {
    require!(
        *vault.owner == *token_program,
        PactlineError::InvalidTokenAccount
    );
    let state = spl_token::state::Account::unpack(&vault.try_borrow_data()?)
        .map_err(|_| PactlineError::InvalidTokenAccount)?;
    require_keys_eq!(state.mint, *mint, PactlineError::InvalidTokenAccount);
    require_keys_eq!(state.owner, *authority, PactlineError::InvalidTokenAccount);
    require!(state.delegate.is_none(), PactlineError::InvalidTokenAccount);
    require!(
        state.close_authority.is_none(),
        PactlineError::InvalidTokenAccount
    );
    Ok(state)
}
