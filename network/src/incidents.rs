use crate::metrics::MetricSample;
use pactline_types::{ProbeOutcome, ProviderId, TimestampMs};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IncidentState {
    Open,
    Resolved,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Incident {
    pub provider: ProviderId,
    pub state: IncidentState,
    pub started_at: TimestampMs,
    pub ended_at: Option<TimestampMs>,
    pub failed_samples: u32,
}

pub fn detect_incident(
    provider: ProviderId,
    samples: &[MetricSample],
    failure_threshold: u32,
) -> Option<Incident> {
    let threshold = failure_threshold.max(1);
    let provider_samples: Vec<_> = samples
        .iter()
        .filter(|sample| sample.provider == provider)
        .collect();
    let failed_samples = provider_samples
        .iter()
        .filter(|sample| sample.outcome != ProbeOutcome::Healthy)
        .count();
    if failed_samples < threshold as usize {
        return None;
    }

    let started_at = provider_samples
        .iter()
        .map(|sample| sample.observed_at.0)
        .min()
        .unwrap_or(0);

    Some(Incident {
        provider,
        state: IncidentState::Open,
        started_at: TimestampMs(started_at),
        ended_at: None,
        failed_samples: u32::try_from(failed_samples).unwrap_or(u32::MAX),
    })
}
