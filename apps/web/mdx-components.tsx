import {
  extendedMdxComponents,
  getMDXComponents,
  type GetMDXComponentsOptions,
} from "@farming-labs/theme/mdx";
import docsConfig from "@/docs.config";

type MDXComponents = Record<string, unknown>;

const BaseTabs = extendedMdxComponents.Tabs;

function SafeTabs(props: Record<string, unknown>) {
  const { style, ...rest } = props;
  const safeStyle = style && typeof style === "object" ? style : undefined;
  return <BaseTabs {...rest} {...(safeStyle ? { style: safeStyle } : {})} />;
}

export function useMDXComponents(components?: MDXComponents) {
  const promptIconRegistry = docsConfig.icons as GetMDXComponentsOptions["icons"];
  const promptOpenDocsProviders =
    docsConfig.pageActions?.openDocs && typeof docsConfig.pageActions.openDocs === "object"
      ? (docsConfig.pageActions.openDocs.providers as GetMDXComponentsOptions["openDocsProviders"])
      : undefined;

  return getMDXComponents(
    {
      Tabs: SafeTabs,
      ...(docsConfig.components as MDXComponents | undefined),
      ...components,
    },
    {
      onCopyClick: docsConfig.onCopyClick,
      theme: docsConfig.theme,
      icons: promptIconRegistry,
      openDocsProviders: promptOpenDocsProviders,
    },
  );
}
