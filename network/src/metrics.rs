use pactline_types::{ProbeOutcome, ProviderId, TimestampMs};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MetricSample {
    pub provider: ProviderId,
    pub outcome: ProbeOutcome,
    pub latency_ms: u64,
    pub observed_at: TimestampMs,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct MetricsSummary {
    pub sample_count: usize,
    pub healthy_count: usize,
    pub average_latency_ms: u64,
    pub maximum_latency_ms: u64,
}

impl MetricsSummary {
    pub fn from_samples(samples: &[MetricSample]) -> Self {
        let mut total_latency = 0_u128;
        let mut maximum_latency = 0_u64;
        let mut healthy_count = 0;

        for sample in samples {
            total_latency += u128::from(sample.latency_ms);
            maximum_latency = maximum_latency.max(sample.latency_ms);
            if sample.outcome == ProbeOutcome::Healthy {
                healthy_count += 1;
            }
        }

        let average_latency = if samples.is_empty() {
            0
        } else {
            (total_latency / samples.len() as u128) as u64
        };

        Self {
            sample_count: samples.len(),
            healthy_count,
            average_latency_ms: average_latency,
            maximum_latency_ms: maximum_latency,
        }
    }
}
