use anchor_lang::prelude::*;

#[account]
pub struct Provider {
    pub authority: Pubkey,
    pub settlement_authority: Pubkey,
    pub active: bool,
    pub guarantees_created: u64,
    pub bump: u8,
}

impl Provider {
    pub const LEN: usize = 8 + 32 + 32 + 1 + 8 + 1;
}
