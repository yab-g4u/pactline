use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum AttestationOutcome {
    Passed,
    Breached,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ClaimState {
    Evidence,
    Open,
    Resolved,
}

#[account]
pub struct Claim {
    pub guarantee: Pubkey,
    pub attester: Pubkey,
    pub outcome: AttestationOutcome,
    pub evidence_hash: [u8; 32],
    pub observed_at: i64,
    pub state: ClaimState,
    pub bump: u8,
}

impl Claim {
    pub const LEN: usize = 8 + 32 + 32 + 1 + 32 + 8 + 1 + 1;
}
