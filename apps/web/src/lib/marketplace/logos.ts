export interface ProviderLogoSpec {
  providerId: string;
  displayName: string;
  src: string;
  frameTone: "light" | "warm" | "dark" | "blue" | "navy" | "crimson";
}

export const PROVIDER_LOGOS: Record<string, ProviderLogoSpec> = {
  openai: {
    providerId: "openai",
    displayName: "OpenAI",
    src: "/assets/aistudio/image_a2b58637.png",
    frameTone: "light",
  },
  anthropic: {
    providerId: "anthropic",
    displayName: "Anthropic",
    src: "/assets/aistudio/image_ec74702c.png",
    frameTone: "warm",
  },
  google: {
    providerId: "google",
    displayName: "Google",
    src: "/assets/aistudio/image_2e7cd7ef.png",
    frameTone: "light",
  },
  deepseek: {
    providerId: "deepseek",
    displayName: "DeepSeek",
    src: "/assets/aistudio/image_a71e8c55.png",
    frameTone: "light",
  },
  mistral: {
    providerId: "mistral",
    displayName: "Mistral AI",
    src: "/assets/aistudio/image_52b54836.png",
    frameTone: "light",
  },
  xai: {
    providerId: "xai",
    displayName: "xAI",
    src: "/assets/aistudio/image_de5d8c4a.png",
    frameTone: "light",
  },
  groq: {
    providerId: "groq",
    displayName: "Groq",
    src: "/assets/aistudio/image_8729b174.png",
    frameTone: "dark",
  },
  together: {
    providerId: "together",
    displayName: "Together AI",
    src: "/assets/aistudio/image_09e51725.png",
    frameTone: "blue",
  },
  fireworks: {
    providerId: "fireworks",
    displayName: "Fireworks AI",
    src: "/assets/aistudio/image_a745f244.png",
    frameTone: "light",
  },
  cerebras: {
    providerId: "cerebras",
    displayName: "Cerebras",
    src: "/assets/aistudio/image_5af8094a.png",
    frameTone: "light",
  },
  deepinfra: {
    providerId: "deepinfra",
    displayName: "DeepInfra",
    src: "/assets/aistudio/image_d3a9d0aa.png",
    frameTone: "navy",
  },
  replicate: {
    providerId: "replicate",
    displayName: "Replicate",
    src: "/assets/aistudio/image_f8bf2b22.png",
    frameTone: "crimson",
  },
};

export const FEATURED_PROVIDER_IDS: readonly string[] = [
  "openai",
  "anthropic",
  "google",
  "deepseek",
  "mistral",
  "xai",
  "groq",
  "together",
  "fireworks",
  "cerebras",
  "deepinfra",
  "replicate",
];

export function getProviderLogo(providerId: string): ProviderLogoSpec | null {
  return PROVIDER_LOGOS[providerId.toLowerCase()] ?? null;
}

export function logoFrameBackground(tone: ProviderLogoSpec["frameTone"]): string {
  switch (tone) {
    case "dark":
      return "#000000";
    case "warm":
      return "#f5f1ea";
    case "blue":
      return "#2546f0";
    case "navy":
      return "#070f2b";
    case "crimson":
      return "#e11d48";
    default:
      return "#ffffff";
  }
}
