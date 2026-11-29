use solana_pubkey::Pubkey;

pub const SYSTEM_PROGRAM_ID: Pubkey = Pubkey::from_str_const("11111111111111111111111111111111");
pub const SPL_TOKEN_PROGRAM_ID: Pubkey =
    Pubkey::from_str_const("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ASSOCIATED_TOKEN_PROGRAM_ID: Pubkey =
    Pubkey::from_str_const("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
pub const RENT_SYSVAR_ID: Pubkey =
    Pubkey::from_str_const("SysvarRent111111111111111111111111111111111");

pub struct ProviderAddress {
    pub address: Pubkey,
    pub bump: u8,
}

pub struct GuaranteeAddress {
    pub address: Pubkey,
    pub bump: u8,
}

pub struct VaultAddress {
    pub address: Pubkey,
    pub bump: u8,
}

pub struct ClaimAddress {
    pub address: Pubkey,
    pub bump: u8,
}

pub fn provider_pda(program_id: &Pubkey, authority: &Pubkey) -> ProviderAddress {
    let (address, bump) =
        Pubkey::find_program_address(&[b"provider", authority.as_ref()], program_id);
    ProviderAddress { address, bump }
}

pub fn guarantee_pda(
    program_id: &Pubkey,
    provider: &Pubkey,
    beneficiary: &Pubkey,
    guarantee_id: u64,
) -> GuaranteeAddress {
    let id_bytes = guarantee_id.to_le_bytes();
    let (address, bump) = Pubkey::find_program_address(
        &[
            b"guarantee",
            provider.as_ref(),
            beneficiary.as_ref(),
            &id_bytes,
        ],
        program_id,
    );
    GuaranteeAddress { address, bump }
}

pub fn vault_pda(program_id: &Pubkey, guarantee: &Pubkey) -> VaultAddress {
    let (address, bump) = Pubkey::find_program_address(&[b"vault", guarantee.as_ref()], program_id);
    VaultAddress { address, bump }
}

pub fn claim_pda(program_id: &Pubkey, guarantee: &Pubkey) -> ClaimAddress {
    let (address, bump) = Pubkey::find_program_address(&[b"claim", guarantee.as_ref()], program_id);
    ClaimAddress { address, bump }
}

pub fn associated_token_address(owner: &Pubkey, mint: &Pubkey, token_program: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), token_program.as_ref(), mint.as_ref()],
        &ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    .0
}

pub fn vault_token_address(
    program_id: &Pubkey,
    guarantee: &Pubkey,
    mint: &Pubkey,
    token_program: &Pubkey,
) -> Pubkey {
    associated_token_address(
        &vault_pda(program_id, guarantee).address,
        mint,
        token_program,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derives_ata_with_token_program_seed_order() {
        let owner = Pubkey::new_unique();
        let mint = Pubkey::new_unique();
        let token_program = SPL_TOKEN_PROGRAM_ID;
        let (expected, _) = Pubkey::find_program_address(
            &[owner.as_ref(), token_program.as_ref(), mint.as_ref()],
            &ASSOCIATED_TOKEN_PROGRAM_ID,
        );
        assert_eq!(
            associated_token_address(&owner, &mint, &token_program),
            expected
        );
    }
}
