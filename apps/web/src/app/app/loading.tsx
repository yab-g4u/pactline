export default function AppLoading() {
  return (
    <div style={{ padding: "40px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
      <span className="micro">Loading Pactline Control Plane…</span>
      <div
        style={{
          height: 120,
          borderRadius: 12,
          border: "1px solid var(--line)",
          background: "var(--paper-2)",
        }}
      />
      <div className="pa-grid-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              height: 96,
              borderRadius: 12,
              border: "1px solid var(--line)",
              background: "var(--paper-2)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
