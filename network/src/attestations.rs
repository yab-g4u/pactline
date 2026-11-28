use pactline_errors::{PactlineError, Result};
use pactline_types::{AttestationOutcome, GuaranteeId, ProviderId, TimestampMs};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Attestation {
    pub guarantee: GuaranteeId,
    pub provider: ProviderId,
    pub attester: String,
    pub outcome: AttestationOutcome,
    pub evidence_digest: [u8; 32],
    pub observed_at: TimestampMs,
}

impl Attestation {
    pub fn new(
        guarantee: GuaranteeId,
        provider: ProviderId,
        attester: impl Into<String>,
        outcome: AttestationOutcome,
        evidence_digest: [u8; 32],
        observed_at: TimestampMs,
    ) -> Result<Self> {
        let attester = attester.into();
        if attester.trim().is_empty() {
            return Err(PactlineError::InvalidValue {
                field: "attester",
                message: "must not be empty".to_owned(),
            });
        }
        if evidence_digest == [0_u8; 32] {
            return Err(PactlineError::InvalidValue {
                field: "evidence_digest",
                message: "must not be all zeroes".to_owned(),
            });
        }
        Ok(Self {
            guarantee,
            provider,
            attester,
            outcome,
            evidence_digest,
            observed_at,
        })
    }

    pub fn is_breach(&self) -> bool {
        self.outcome == AttestationOutcome::Breached
    }
}
