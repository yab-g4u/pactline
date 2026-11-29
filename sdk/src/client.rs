use pactline_config::PactlineConfig;
use pactline_errors::Result;
use pactline_solana::{
    accounts::{
        decode_claim, decode_guarantee, decode_provider, ClaimAccount, GuaranteeAccount,
        ProviderAccount,
    },
    pda::{claim_pda, guarantee_pda, provider_pda, vault_pda, vault_token_address},
    AccountGateway, PactlineProgram,
};
use solana_pubkey::Pubkey;

#[derive(Debug, Clone)]
pub struct PactlineClient<G> {
    gateway: G,
    program: PactlineProgram,
}

impl<G: AccountGateway> PactlineClient<G> {
    pub fn new(gateway: G, program: PactlineProgram) -> Self {
        Self { gateway, program }
    }

    pub fn from_config(gateway: G, config: &PactlineConfig) -> Result<Self> {
        Ok(Self::new(gateway, PactlineProgram::from_config(config)?))
    }

    pub fn from_program_id(gateway: G, program_id: &str) -> Result<Self> {
        let mut config = PactlineConfig::default();
        config.program_id = program_id.to_owned();
        Self::from_config(gateway, &config)
    }

    pub const fn program(&self) -> &PactlineProgram {
        &self.program
    }

    pub const fn program_id(&self) -> &Pubkey {
        self.program.program_id()
    }

    pub fn provider_address(&self, authority: &Pubkey) -> Pubkey {
        provider_pda(self.program_id(), authority).address
    }

    pub fn guarantee_address(
        &self,
        provider: &Pubkey,
        beneficiary: &Pubkey,
        guarantee_id: u64,
    ) -> Pubkey {
        guarantee_pda(self.program_id(), provider, beneficiary, guarantee_id).address
    }

    pub fn vault_address(&self, guarantee: &Pubkey) -> Pubkey {
        vault_pda(self.program_id(), guarantee).address
    }

    pub fn vault_token_address(&self, guarantee: &Pubkey) -> Pubkey {
        vault_token_address(
            self.program_id(),
            guarantee,
            self.program.usdc_mint(),
            self.program.token_program(),
        )
    }

    pub fn claim_address(&self, guarantee: &Pubkey) -> Pubkey {
        claim_pda(self.program_id(), guarantee).address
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
