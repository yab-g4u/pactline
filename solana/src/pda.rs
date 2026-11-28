use solana_pubkey::Pubkey;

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
