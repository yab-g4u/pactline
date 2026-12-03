import { CaseWorkspaceClient } from "@/components/bidbox/case-workspace";
import { resolveSafeSearxngUrl } from "@/lib/bidbox/search-guard";

export const dynamic = "force-dynamic";

export default async function AppCaseDetailPage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await params;
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const searxngConfigured = Boolean(resolveSafeSearxngUrl(process.env.SEARXNG_URL));
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());

  return (
    <CaseWorkspaceClient
      caseId={caseId}
      geminiConfigured={geminiConfigured}
      groqConfigured={groqConfigured}
      searxngConfigured={searxngConfigured}
      backendConfigured={backendConfigured}
    />
  );
}
