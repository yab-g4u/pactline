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
    #[msg("Evidence timestamp must be positive and within the guarantee period")]
    InvalidEvidenceTimestamp,
    #[msg("Collateral is insufficient for this claim")]
    InsufficientCollateral,
    #[msg("Collateral or provider counter overflowed")]
    Overflow,
    #[msg("Provided account does not match its program-derived address")]
    InvalidPda,
    #[msg("Collateral cannot be withdrawn before settlement or expiry")]
    WithdrawalTooEarly,
    #[msg("Signer is not authorized for this provider")]
    Unauthorized,
    #[msg("Provider is inactive")]
    ProviderInactive,
    #[msg("Guarantee has expired")]
    GuaranteeExpired,
    #[msg("Mint must be a six-decimal SPL token owned by the selected token program")]
    InvalidMint,
    #[msg("Token program is not executable or does not own the supplied mint")]
    InvalidTokenProgram,
    #[msg("Token account does not match the expected mint, authority, or token program")]
    InvalidTokenAccount,
    #[msg("Recorded collateral does not match the vault token balance")]
    CollateralMismatch,
}
