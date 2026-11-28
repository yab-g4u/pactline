import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = (await getServerSessionUser()) ?? createDemoSessionUser();

  return <AppShell user={user}>{children}</AppShell>;
}
