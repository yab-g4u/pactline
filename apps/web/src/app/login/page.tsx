import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { LoginForm } from "@/components/login-form";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (session) {
    redirect("/app");
  }
  const params = await searchParams;
  const requested = typeof params.next === "string" ? params.next : null;
  const nextPath =
    requested && (requested === "/app" || requested.startsWith("/app/")) && !requested.startsWith("//")
      ? requested
      : "/app";

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Link className="brand auth-brand" href="/">
          <BrandMark />
          <span>Pactline</span>
        </Link>
        <div className="auth-aside-copy">
          <span className="eyebrow">
            <i />
            AI inference marketplace
          </span>
          <h2>Discover. Compare. Access. Manage.</h2>
          <p>
            One workspace for providers, real inference, measured evidence, and
            USDC settlement on Solana devnet.
          </p>
        </div>
        <div className="auth-aside-facts">
          <div>
            <span className="micro">Gateway</span>
            <strong>OpenAI-compatible chat completions</strong>
          </div>
          <div>
            <span className="micro">Evidence</span>
            <strong>Measured, catalog, and browser-local data kept separate</strong>
          </div>
          <div>
            <span className="micro">Settlement</span>
            <strong>USDC on Solana devnet, verified on-chain</strong>
          </div>
        </div>
        <p className="auth-aside-foot">
          Devnet only. Not audited. No fabricated transactions or provider metrics.
        </p>
      </aside>

      <main className="auth-main">
        <LoginForm nextPath={nextPath} />
      </main>
    </div>
  );
}
