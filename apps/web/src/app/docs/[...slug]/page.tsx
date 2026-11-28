import { notFound } from "next/navigation";
import { DocsView } from "@/components/docs-view";
import { DOC_ARTICLES } from "@/lib/docs-content";

export default async function DocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const key = slug[0];
  const article = DOC_ARTICLES.find((item) => item.slug === key);
  if (!article) {
    notFound();
  }
  return <DocsView article={article} />;
}
