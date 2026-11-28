export type SessionMode = "wallet" | "guest";

export interface Session {
  address: string | null;
  mode: SessionMode;
  iat: number;
}

export function sessionScope(session: Session): string {
  return session.address ?? "guest";
}
