use pactline_network::{detect_incident, IncidentState, MetricSample, MetricsSummary};
use pactline_tests::sample_provider_id;
use pactline_types::{ProbeOutcome, TimestampMs};

#[test]
fn summarizes_provider_health_and_latency() {
    let samples = vec![
        MetricSample {
            provider: sample_provider_id(),
            outcome: ProbeOutcome::Healthy,
            latency_ms: 20,
            observed_at: TimestampMs(1),
        },
        MetricSample {
            provider: sample_provider_id(),
            outcome: ProbeOutcome::Unavailable,
            latency_ms: 60,
            observed_at: TimestampMs(2),
        },
    ];

    let summary = MetricsSummary::from_samples(&samples);
    assert_eq!(summary.sample_count, 2);
    assert_eq!(summary.healthy_count, 1);
    assert_eq!(summary.average_latency_ms, 40);
    assert_eq!(summary.maximum_latency_ms, 60);
}

#[test]
fn detects_non_consecutive_provider_failures() {
    let provider = sample_provider_id();
    let samples = vec![
        MetricSample {
            provider: provider.clone(),
            outcome: ProbeOutcome::Unavailable,
            latency_ms: 10,
            observed_at: TimestampMs(1),
        },
        MetricSample {
            provider: provider.clone(),
            outcome: ProbeOutcome::Healthy,
            latency_ms: 10,
            observed_at: TimestampMs(2),
        },
        MetricSample {
            provider: provider.clone(),
            outcome: ProbeOutcome::Unavailable,
            latency_ms: 10,
            observed_at: TimestampMs(3),
        },
    ];

    let incident = detect_incident(provider, &samples, 2).expect("two failures open an incident");
    assert_eq!(incident.state, IncidentState::Open);
    assert_eq!(incident.failed_samples, 2);
    assert_eq!(incident.started_at, TimestampMs(1));
}
