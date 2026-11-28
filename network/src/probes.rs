use pactline_errors::Result;
use pactline_types::{ProbeOutcome, ProviderId, TimestampMs};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProbeTarget {
    pub provider: ProviderId,
    pub endpoint: String,
    pub timeout_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProbeResult {
    pub provider: ProviderId,
    pub status_code: Option<u16>,
    pub latency_ms: u64,
    pub observed_at: TimestampMs,
    pub error: Option<String>,
}

impl ProbeResult {
    pub fn outcome(&self) -> ProbeOutcome {
        match (self.status_code, self.error.as_deref()) {
            (_, Some(_)) | (None, None) => ProbeOutcome::Unavailable,
            (Some(status), None) if (200..400).contains(&status) => ProbeOutcome::Healthy,
            (Some(_), None) => ProbeOutcome::Degraded,
        }
    }

    pub fn is_healthy(&self) -> bool {
        self.outcome() == ProbeOutcome::Healthy
    }
}

pub trait ProviderProbe {
    fn probe(&self, target: &ProbeTarget) -> Result<ProbeResult>;
}
