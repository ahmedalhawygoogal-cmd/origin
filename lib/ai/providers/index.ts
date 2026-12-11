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
import { ProviderError, type ImageProvider, type TextProvider } from "../types";

/**
 * Provider registry. Only providers with the env they need are constructed, so
 * `AI_TEXT_PROVIDERS=groq,gemini` with just a Groq key simply skips Gemini
 * instead of failing at request time.
 */

export const DEFAULT_TEXT_ORDER = ["groq", "gemini", "openrouter"];
export const DEFAULT_IMAGE_ORDER = ["cloudflare", "pollinations"];
/**
 * Onboarding and the daily spark share one lane. OpenRouter leads it and Gemini
 * is the backup, so Groq stays free for scene writing and roleplay.
 */
export const DEFAULT_SPARK_ORDER = ["openrouter", "gemini", "groq"];

export function hasTextProviders(): boolean {
  return buildTextProviders().length > 0;
}

function buildTextProvidersInOrder(order: string[]): TextProvider[] {
  const providers: TextProvider[] = [];
  for (const name of order) {
    const provider = buildTextProvider(name);
    if (provider) providers.push(provider);
  }
  return providers;
}

export function buildTextProviders(): TextProvider[] {
  return buildTextProvidersInOrder(
    parseProviderList(process.env.AI_TEXT_PROVIDERS, DEFAULT_TEXT_ORDER),
  );
}

/** Onboarding and the spark use the cheap lane; scene work keeps AI_TEXT_PROVIDERS. */
function buildCreativeProviders(): TextProvider[] {
  return buildTextProvidersInOrder(
    parseProviderList(process.env.AI_SPARK_PROVIDERS, DEFAULT_SPARK_ORDER),
  );
}

export function buildOnboardingProviders(): TextProvider[] {
  return buildCreativeProviders();
}

/** Sized for one generated spark a day; the writer's main model stays free. */
export function buildSparkProviders(): TextProvider[] {
  return buildCreativeProviders();
}

function buildTextProvider(name: string): TextProvider | null {
  switch (name) {
    case "groq": {
      const key = process.env.GROQ_API_KEY;
      if (!key) return null;
      return createGroqProvider(key, process.env.GROQ_MODEL);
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
      console.warn(`[origin] unknown text provider in AI_TEXT_PROVIDERS: ${name}`);
      return null;
  }
}

export function buildImageProviders(): ImageProvider[] {
  const order = parseProviderList(process.env.AI_IMAGE_PROVIDERS, DEFAULT_IMAGE_ORDER);
  const providers: ImageProvider[] = [];

  for (const name of order) {
    switch (name) {
      case "cloudflare": {
        const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
        const token = process.env.CLOUDFLARE_API_TOKEN;
        if (!accountId || !token) break;
        providers.push(
          createCloudflareProvider(accountId, token, process.env.CLOUDFLARE_IMAGE_MODEL),
        );
        break;
      }
      case "pollinations":
        providers.push(createPollinationsProvider());
        break;
      default:
        console.warn(`[origin] unknown image provider in AI_IMAGE_PROVIDERS: ${name}`);
    }
  }
  return providers;
}

/** Model names for the event log, so traces never print a key. */
export function providerModels() {
  return {
    groq: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    gemini: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    openrouter: process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
    cloudflare: process.env.CLOUDFLARE_IMAGE_MODEL || DEFAULT_CLOUDFLARE_IMAGE_MODEL,
    pollinations: "flux",
  } as Record<string, string>;
}

export function noTextProviderError(): ProviderError {
  return new ProviderError({
    provider: "none",
    category: "auth",
    message:
      "No text provider is configured. Add GROQ_API_KEY, GEMINI_API_KEY or OPENROUTER_API_KEY to .env.local.",
  });
}
