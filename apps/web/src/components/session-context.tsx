"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Session } from "@/lib/session";

interface WorkspaceSession {
  session: Session;
  scope: string;
}

const SessionContext = createContext<WorkspaceSession | null>(null);

export function SessionProvider({
  session,
  scope,
  children,
}: WorkspaceSession & { children: ReactNode }) {
  return (
    <SessionContext.Provider value={{ session, scope }}>
      {children}
    </SessionContext.Provider>
  );
}

const FALLBACK_SESSION: WorkspaceSession = {
  session: { address: null, mode: "guest", iat: 0 },
  scope: "guest",
};

export function useWorkspaceSession(): WorkspaceSession {
  return useContext(SessionContext) ?? FALLBACK_SESSION;
}
