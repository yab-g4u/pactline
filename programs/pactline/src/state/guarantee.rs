use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum GuaranteeState {
    Pending,
    Active,
    Disputed,
    Settled,
    Closed,
}

#[account]
pub struct Guarantee {
    pub provider: Pubkey,
    pub beneficiary: Pubkey,
    pub id: u64,
    pub amount: u64,
    pub expires_at: i64,
    pub collateral: u64,
    pub mint: Pubkey,
    pub token_program: Pubkey,
    pub state: GuaranteeState,
    pub guarantee_bump: u8,
    pub vault_bump: u8,
    pub claim_bump: u8,
}

impl Guarantee {
    pub const LEN: usize = 8 + 32 + 32 + 8 + 8 + 8 + 8 + 32 + 32 + 1 + 1 + 1 + 1;

    pub fn payout_amount(&self) -> u64 {
        self.amount.min(self.collateral)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn payout_is_capped_by_available_collateral() {
        let guarantee = Guarantee {
            provider: Pubkey::default(),
            beneficiary: Pubkey::default(),
            id: 1,
            amount: 500,
            expires_at: 0,
            collateral: 200,
            mint: Pubkey::default(),
            token_program: Pubkey::default(),
            state: GuaranteeState::Disputed,
            guarantee_bump: 0,
            vault_bump: 0,
            claim_bump: 0,
        };
        assert_eq!(guarantee.payout_amount(), 200);
    }
}
