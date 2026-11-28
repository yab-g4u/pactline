use crate::client::PactlineClient;
use pactline_errors::Result;
use pactline_solana::{accounts::GuaranteeAccount, AccountGateway};
use solana_pubkey::Pubkey;

pub struct GuaranteeClient<G> {
    client: PactlineClient<G>,
}

impl<G: AccountGateway> GuaranteeClient<G> {
    pub fn new(client: PactlineClient<G>) -> Self {
        Self { client }
    }

    pub fn address_for(
        &self,
        provider: &Pubkey,
        beneficiary: &Pubkey,
        guarantee_id: u64,
    ) -> Pubkey {
        self.client
            .guarantee_address(provider, beneficiary, guarantee_id)
    }

    pub fn get(
        &self,
        provider: &Pubkey,
        beneficiary: &Pubkey,
        guarantee_id: u64,
    ) -> Result<GuaranteeAccount> {
        self.client
            .get_guarantee(&self.address_for(provider, beneficiary, guarantee_id))
    }
}
