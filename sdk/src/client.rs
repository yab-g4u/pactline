use pactline_errors::{PactlineError, Result};
use pactline_solana::{
    accounts::{
        decode_claim, decode_guarantee, decode_provider, ClaimAccount, GuaranteeAccount,
        ProviderAccount,
    },
    pda::{claim_pda, guarantee_pda, provider_pda},
    AccountGateway,
};
use solana_pubkey::Pubkey;

#[derive(Debug, Clone)]
pub struct PactlineClient<G> {
    gateway: G,
    program_id: Pubkey,
}

impl<G: AccountGateway> PactlineClient<G> {
    pub fn new(gateway: G, program_id: Pubkey) -> Result<Self> {
        if program_id == Pubkey::default() {
            return Err(PactlineError::Configuration {
                key: "PACTLINE_PROGRAM_ID".to_owned(),
                message: "must not be the default public key".to_owned(),
            });
        }
        Ok(Self {
            gateway,
            program_id,
        })
    }

    pub fn from_program_id(gateway: G, program_id: &str) -> Result<Self> {
        let program_id =
            program_id
                .parse::<Pubkey>()
                .map_err(|error| PactlineError::Configuration {
                    key: "PACTLINE_PROGRAM_ID".to_owned(),
                    message: error.to_string(),
                })?;
        Self::new(gateway, program_id)
    }

    pub const fn program_id(&self) -> &Pubkey {
        &self.program_id
    }

    pub fn provider_address(&self, authority: &Pubkey) -> Pubkey {
        provider_pda(&self.program_id, authority).address
    }

    pub fn guarantee_address(
        &self,
        provider: &Pubkey,
        beneficiary: &Pubkey,
        guarantee_id: u64,
    ) -> Pubkey {
        guarantee_pda(&self.program_id, provider, beneficiary, guarantee_id).address
    }

    pub fn claim_address(&self, guarantee: &Pubkey) -> Pubkey {
        claim_pda(&self.program_id, guarantee).address
    }

    pub fn get_provider(&self, address: &Pubkey) -> Result<ProviderAccount> {
        decode_provider(&self.gateway.get_account_data(address)?)
    }

    pub fn get_guarantee(&self, address: &Pubkey) -> Result<GuaranteeAccount> {
        decode_guarantee(&self.gateway.get_account_data(address)?)
    }

    pub fn get_claim(&self, address: &Pubkey) -> Result<ClaimAccount> {
        decode_claim(&self.gateway.get_account_data(address)?)
    }
}
