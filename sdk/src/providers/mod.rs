use crate::client::PactlineClient;
use pactline_errors::Result;
use pactline_solana::{accounts::ProviderAccount, AccountGateway};
use solana_pubkey::Pubkey;

pub struct ProviderClient<G> {
    client: PactlineClient<G>,
}

impl<G: AccountGateway> ProviderClient<G> {
    pub fn new(client: PactlineClient<G>) -> Self {
        Self { client }
    }

    pub fn address_for(&self, authority: &Pubkey) -> Pubkey {
        self.client.provider_address(authority)
    }

    pub fn get(&self, authority: &Pubkey) -> Result<ProviderAccount> {
        self.client.get_provider(&self.address_for(authority))
    }
}
