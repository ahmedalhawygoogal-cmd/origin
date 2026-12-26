import { parseProviderList } from "../router";
import { createGroqProvider, DEFAULT_GROQ_MODEL } from "./groq";
import { createGeminiProvider, DEFAULT_GEMINI_MODEL } from "./gemini";
import {
  createOpenRouterProvider,
  DEFAULT_OPENROUTER_MODEL,
} from "./openrouter";
import {
  createCloudflareProvider,
  DEFAULT_CLOUDFLARE_IMAGE_MODEL,
} from "./cloudflare";
import { createPollinationsProvider } from "./pollinations";
import {
  createNvidiaProvider,
  DEFAULT_NVIDIA_CHAT_1_MODEL,
  DEFAULT_NVIDIA_CHAT_2_MODEL,
  DEFAULT_NVIDIA_MODEL,
} from "./nvidia";
import {
  createJarvisTextProvider,
  DEFAULT_JARVIS_BASE_URL,
  DEFAULT_JARVIS_MODEL,
} from "./jarvis";
import {
  createHuggingFaceProvider,
  HUGGINGFACE_IMAGE_MODEL,
} from "./huggingface";
import type { ImageProvider, TextProvider } from "../types";

/**
 * Provider registry, split into the lanes the orchestrator owns:
 *
 *   text      scene writing, formatting, bubble text and canon checks
 *   roleplay  «عِش المشهد»
 *   spark     onboarding (six answers + story seed) and the daily spark
 *
 * Each lane is an ordered list; the first healthy provider answers. A provider
 * with no key is skipped silently, so one key per lane is enough to start.
 */

export const DEFAULT_TEXT_ORDER = ["groq", "nvidia", "gemini_orchestrator"];
/* Groq's roleplay key speaks the most natural Arabic fastest, then NVIDIA and
   the Gemini orchestrator key take over when it is down or cooling. */
export const DEFAULT_ROLEPLAY_ORDER = [
  "groq_roleplay",
  "nvidia",
  "gemini_orchestrator",
];
/* Speed first: Daily Spark must land in about a second. */
export const DEFAULT_SPARK_ORDER = [
  "groq",
  "nvidia_spark",
  "gemini_orchestrator",
  "openrouter",
];
/* Cloudflare FLUX.2 klein first for better prompt following and multi-character
   anatomy, then the keyless Pollinations FLUX, then Hugging Face. A 402 or rate
   limit parks the provider, so the next lane answers at once. */
export const DEFAULT_IMAGE_ORDER = ["cloudflare", "pollinations", "huggingface"];

function buildTextProvidersInOrder(order: string[]): TextProvider[] {
  const providers: TextProvider[] = [];
  for (const name of order) {
    const provider = buildTextProvider(name);
    if (provider) providers.push(provider);
  }
  return providers;
}

/** Lane 1: writing, formatting, bubble text and deep canon checks. */
export function buildTextProviders(): TextProvider[] {
  return buildTextProvidersInOrder(
    parseProviderList(process.env.AI_TEXT_PROVIDERS, DEFAULT_TEXT_ORDER),
  );
}

/** Lane 2: roleplay keeps its own keys so scene writing is never blocked. */
export function buildRoleplayProviders(): TextProvider[] {
  return buildTextProvidersInOrder(
    parseProviderList(process.env.AI_ROLEPLAY_PROVIDERS, DEFAULT_ROLEPLAY_ORDER),
  );
}

/**
 * Lane 3: onboarding and the daily spark.
 *
 * The creative lane always keeps its own fallbacks at the end of the env order.
 * A deployment that sets AI_SPARK_PROVIDERS to a single vendor still fails over
 * to NVIDIA Spark and the Gemini orchestrator key when that vendor is down.
 */
function buildCreativeProviders(): TextProvider[] {
  const order = parseProviderList(process.env.AI_SPARK_PROVIDERS, DEFAULT_SPARK_ORDER);
  const tail = DEFAULT_SPARK_ORDER.filter((name) => !order.includes(name));
  return buildTextProvidersInOrder([...order, ...tail]);
}

/* Onboarding writes a full Bible and opening scene, so it falls back across
   every configured fast key: Groq, all NVIDIA keys, Jarvis, both Gemini keys
   and OpenRouter. A deployment with only agent keys still gets a proposal. */
export const DEFAULT_ONBOARDING_ORDER = [
  "groq",
  "nvidia_spark",
  "nvidia",
  "nvidia_chat_1",
  "nvidia_chat_2",
  "jarvis",
  "gemini_orchestrator",
  "gemini",
  "openrouter",
];

export function buildOnboardingProviders(): TextProvider[] {
  const order = parseProviderList(
    process.env.AI_SPARK_PROVIDERS,
    DEFAULT_ONBOARDING_ORDER,
  );
  const tail = DEFAULT_ONBOARDING_ORDER.filter((name) => !order.includes(name));
  return buildTextProvidersInOrder([...order, ...tail]);
}

/** Sized for one generated spark a day; the writer's main model stays free. */
export function buildSparkProviders(): TextProvider[] {
  return buildCreativeProviders();
}

/**
 * One provider by lane name, for the diagnostic route and the registry.
 *
 * `reasoningFallback` is false everywhere except the diagnostic route: a
 * writer-facing lane must never stream model thinking as its answer.
 */
export function buildTextProvider(
  name: string,
  options?: { reasoningFallback?: boolean },
): TextProvider | null {
  switch (name) {
    case "groq": {
      const key = process.env.GROQ_API_KEY;
      if (!key) return null;
      return createGroqProvider(key, process.env.GROQ_MODEL);
    }
    case "groq_roleplay": {
      const key = process.env.GROQ_ROLEPLAY_API_KEY;
      if (!key) return null;
      return createGroqProvider(
        key,
        process.env.GROQ_ROLEPLAY_MODEL || process.env.GROQ_MODEL,
      );
    }
    case "nvidia": {
      const key = process.env.NVIDIA_TEXT_API_KEY;
      if (!key) return null;
      return createNvidiaProvider(
        "nvidia",
        key,
        process.env.NVIDIA_TEXT_MODEL,
        options?.reasoningFallback === true,
      );
    }
    case "nvidia_spark": {
      const key = process.env.NVIDIA_SPARK_API_KEY;
      if (!key) return null;
      return createNvidiaProvider(
        "nvidia_spark",
        key,
        process.env.NVIDIA_SPARK_MODEL,
        options?.reasoningFallback === true,
      );
    }
    case "nvidia_chat_1": {
      const key = process.env.NVIDIA_CHAT_API_KEY;
      if (!key) return null;
      return createNvidiaProvider(
        "nvidia_chat_1",
        key,
        DEFAULT_NVIDIA_CHAT_1_MODEL,
        options?.reasoningFallback === true,
      );
    }
    case "nvidia_chat_2": {
      const key = process.env.NVIDIA_CHAT_API_KEY_2;
      if (!key) return null;
      return createNvidiaProvider(
        "nvidia_chat_2",
        key,
        DEFAULT_NVIDIA_CHAT_2_MODEL,
        options?.reasoningFallback === true,
      );
    }
    case "jarvis": {
      const key = process.env.JARVIS_API_KEY;
      if (!key) return null;
      return createJarvisTextProvider(key, {
        name: "jarvis",
        baseUrl: process.env.JARVIS_BASE_URL || DEFAULT_JARVIS_BASE_URL,
        model: process.env.JARVIS_MODEL || DEFAULT_JARVIS_MODEL,
      });
    }
    case "gemini_orchestrator": {
      const key = process.env.GEMINI_ORCHESTRATOR_API_KEY;
      if (!key) return null;
      return createGeminiProvider(
        key,
        process.env.GEMINI_ORCHESTRATOR_MODEL,
        "gemini_orchestrator",
      );
    }
    case "gemini": {
      const key = process.env.GEMINI_API_KEY;
      if (!key) return null;
      return createGeminiProvider(key, process.env.GEMINI_MODEL);
    }
    case "openrouter": {
      const key = process.env.OPENROUTER_API_KEY;
      if (!key) return null;
      return createOpenRouterProvider(key, process.env.OPENROUTER_MODEL);
    }
    default:
      console.warn(`[origin] unknown text provider: ${name}`);
      return null;
  }
}

/** One image provider by name, for the diagnostic route and the registry. */
export function buildImageProvider(name: string): ImageProvider | null {
  switch (name) {
    case "cloudflare": {
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
      const token = process.env.CLOUDFLARE_API_TOKEN;
      if (!accountId || !token) return null;
      return createCloudflareProvider(
        accountId,
        token,
        process.env.CLOUDFLARE_IMAGE_MODEL,
      );
    }
    case "huggingface": {
      const key = process.env.HUGGINGFACE_API_KEY;
      if (!key) return null;
      return createHuggingFaceProvider(key, process.env.HUGGINGFACE_IMAGE_MODEL);
    }
    case "pollinations":
      return createPollinationsProvider();
    default:
      console.warn(`[origin] unknown image provider: ${name}`);
      return null;
  }
}

export function buildImageProviders(): ImageProvider[] {
  const order = parseProviderList(process.env.AI_IMAGE_PROVIDERS, DEFAULT_IMAGE_ORDER);
  const providers: ImageProvider[] = [];

  for (const name of order) {
    const provider = buildImageProvider(name);
    if (provider) providers.push(provider);
  }
  return providers;
}

/** Model names for the event log, so traces never print a key. */
export function providerModels() {
  return {
    groq: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    groq_roleplay:
      process.env.GROQ_ROLEPLAY_MODEL || process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    nvidia: process.env.NVIDIA_TEXT_MODEL || DEFAULT_NVIDIA_MODEL,
    nvidia_spark: process.env.NVIDIA_SPARK_MODEL || DEFAULT_NVIDIA_MODEL,
    nvidia_chat_1: DEFAULT_NVIDIA_CHAT_1_MODEL,
    nvidia_chat_2: DEFAULT_NVIDIA_CHAT_2_MODEL,
    jarvis: process.env.JARVIS_MODEL || DEFAULT_JARVIS_MODEL,
    gemini: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    gemini_orchestrator:
      process.env.GEMINI_ORCHESTRATOR_MODEL || DEFAULT_GEMINI_MODEL,
    openrouter: process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
    cloudflare: process.env.CLOUDFLARE_IMAGE_MODEL || DEFAULT_CLOUDFLARE_IMAGE_MODEL,
    huggingface: process.env.HUGGINGFACE_IMAGE_MODEL || HUGGINGFACE_IMAGE_MODEL,
    pollinations: "flux",
  } as Record<string, string>;
}

