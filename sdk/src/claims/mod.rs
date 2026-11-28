use crate::client::PactlineClient;
use pactline_errors::Result;
use pactline_solana::{accounts::ClaimAccount, AccountGateway};
use solana_pubkey::Pubkey;

pub struct ClaimClient<G> {
    client: PactlineClient<G>,
}

impl<G: AccountGateway> ClaimClient<G> {
    pub fn new(client: PactlineClient<G>) -> Self {
        Self { client }
    }

    pub fn address_for(&self, guarantee: &Pubkey) -> Pubkey {
        self.client.claim_address(guarantee)
    }

    pub fn get(&self, guarantee: &Pubkey) -> Result<ClaimAccount> {
        self.client.get_claim(&self.address_for(guarantee))
    }
}
