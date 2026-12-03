import { CasesListClient } from "@/components/bidbox/cases-list";

export const dynamic = "force-dynamic";

export default function AppCasesPage() {
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());
  return <CasesListClient backendConfigured={backendConfigured} />;
}
