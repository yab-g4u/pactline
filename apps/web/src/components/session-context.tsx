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

export function useWorkspaceSession(): WorkspaceSession {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useWorkspaceSession must be used inside the app shell");
  }
  return value;
}
