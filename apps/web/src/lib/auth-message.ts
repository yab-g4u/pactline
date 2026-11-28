export function buildAuthMessage(address: string, nonce: string): string {
  return [
    "Pactline authentication",
    "",
    `Address: ${address}`,
    `Nonce: ${nonce}`,
    "",
    "This request will not trigger a blockchain transaction or cost any fees.",
  ].join("\n");
}
