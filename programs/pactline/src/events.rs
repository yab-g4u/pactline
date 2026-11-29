use anchor_lang::prelude::*;

#[event]
pub struct ProviderRegistered {
    pub provider: Pubkey,
    pub authority: Pubkey,
    pub settlement_authority: Pubkey,
}

#[event]
pub struct GuaranteeCreated {
    pub guarantee: Pubkey,
    pub provider: Pubkey,
    pub beneficiary: Pubkey,
    pub guarantee_id: u64,
    pub amount: u64,
    pub expires_at: i64,
    pub mint: Pubkey,
}

#[event]
pub struct GuaranteeAccepted {
    pub guarantee: Pubkey,
    pub beneficiary: Pubkey,
}

#[event]
pub struct CollateralFunded {
    pub guarantee: Pubkey,
    pub amount: u64,
    pub total_collateral: u64,
}

#[event]
pub struct ExecutionAttested {
    pub guarantee: Pubkey,
    pub attester: Pubkey,
    pub breached: bool,
    pub evidence_hash: [u8; 32],
}

#[event]
pub struct ClaimOpened {
    pub guarantee: Pubkey,
    pub claim: Pubkey,
    pub beneficiary: Pubkey,
}

#[event]
pub struct ClaimResolved {
    pub guarantee: Pubkey,
    pub claim: Pubkey,
    pub payout: u64,
}

#[event]
pub struct CollateralWithdrawn {
    pub guarantee: Pubkey,
    pub amount: u64,
}
