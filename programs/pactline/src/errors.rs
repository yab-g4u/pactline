use anchor_lang::prelude::*;

#[error_code]
pub enum PactlineError {
    #[msg("Guarantee amount must be greater than zero")]
    InvalidAmount,
    #[msg("Guarantee expiry must be in the future")]
    InvalidExpiry,
    #[msg("Guarantee is not in the required state")]
    InvalidGuaranteeState,
    #[msg("Claim is not in the required state")]
    InvalidClaimState,
    #[msg("Evidence digest must not be empty")]
    InvalidEvidence,
    #[msg("Evidence timestamp cannot be in the future")]
    InvalidEvidenceTimestamp,
    #[msg("Collateral is insufficient for this claim")]
    InsufficientCollateral,
    #[msg("Collateral or provider counter overflowed")]
    Overflow,
    #[msg("Provided account does not match its program-derived address")]
    InvalidPda,
    #[msg("Collateral cannot be withdrawn before settlement or expiry")]
    WithdrawalTooEarly,
}
