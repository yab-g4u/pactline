import { DocsView } from "@/components/docs-view";
import { findDocArticle } from "@/lib/docs-content";

export default function DocsIndexPage() {
  return <DocsView article={findDocArticle("quickstart")} />;
}
