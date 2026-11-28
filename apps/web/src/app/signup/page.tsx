import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getServerSessionUser, sanitizeRedirectPath } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const safeNext = sanitizeRedirectPath(next, "/app");
  const user = await getServerSessionUser();
  if (user) {
    redirect(safeNext);
  }

  return <AuthForm mode="signup" nextPath={safeNext} />;
}
