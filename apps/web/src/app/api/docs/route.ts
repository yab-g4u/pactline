import docsConfig from "@/docs.config";
import { createDocsAPI } from "@farming-labs/next/api";

export const { GET, HEAD, POST } = createDocsAPI(docsConfig);

export const revalidate = false;
