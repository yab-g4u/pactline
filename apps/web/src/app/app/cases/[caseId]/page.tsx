import { CaseWorkspaceClient } from "@/components/bidbox/case-workspace";

export const dynamic = "force-dynamic";

export default async function AppCaseDetailPage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await params;
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());

  return (
    <CaseWorkspaceClient
      caseId={caseId}
      geminiConfigured={geminiConfigured}
      backendConfigured={backendConfigured}
    />
  );
}
