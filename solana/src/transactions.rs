use pactline_errors::{PactlineError, Result};
use solana_hash::Hash;
use solana_instruction::Instruction;
use solana_message::{v0, VersionedMessage};
use solana_pubkey::Pubkey;
use solana_signature::Signature;
use solana_transaction::versioned::VersionedTransaction;

pub fn compile_unsigned_message(
    payer: &Pubkey,
    instructions: &[Instruction],
    recent_blockhash: Hash,
) -> Result<VersionedMessage> {
    v0::Message::try_compile(payer, instructions, &[], recent_blockhash)
        .map(VersionedMessage::V0)
        .map_err(|error| PactlineError::InvalidValue {
            field: "transaction",
            message: error.to_string(),
        })
}

pub fn unsigned_transaction(
    payer: &Pubkey,
    instructions: &[Instruction],
    recent_blockhash: Hash,
) -> Result<VersionedTransaction> {
    let message = compile_unsigned_message(payer, instructions, recent_blockhash)?;
    let signature_count = usize::from(message.header().num_required_signatures);
    Ok(VersionedTransaction {
        signatures: vec![Signature::default(); signature_count],
        message,
    })
}
