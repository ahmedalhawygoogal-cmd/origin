import {
  ProviderError,
  categoryForStatus,
  type ImageProvider,
  type ImageRequest,
  type ImageResult,
} from "../types";
import { isAbort } from "./openaiCompat";

/**
 * FLUX.2 [klein] 4B is the default: it follows multi-character prompts better
 * than FLUX.1 [schnell], accepts an explicit frame, and fits the Workers AI
 * free daily allowance much better than the 9B variant.
 */
export const DEFAULT_CLOUDFLARE_IMAGE_MODEL =
  "@cf/black-forest-labs/flux-2-klein-4b";
export const LEGACY_CLOUDFLARE_IMAGE_MODEL =
  "@cf/black-forest-labs/flux-1-schnell";

const TIMEOUT_MS = 90_000;

/**
 * FLUX.2 models (dev and klein) take multipart form data even for a prompt
 * only. FLUX.1 [schnell] takes JSON `{ prompt }` and rejects width/height.
 */
function usesMultipart(model: string): boolean {
  return /^@cf\/black-forest-labs\/flux-2-/i.test(model);
}

function acceptsDimensions(model: string): boolean {
  return !/flux-1-schnell/i.test(model);
}

/**
 * Answers come back as base64 JPEG under a `result.image` field, not as PNG,
 * so the type is read from the bytes.
 */
function sniffType(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return "image/png";
}

async function callModel(
  url: string,
  apiToken: string,
  model: string,
  request: ImageRequest,
  signal: AbortSignal,
  includeFrame: boolean,
): Promise<Response> {
  if (usesMultipart(model)) {
    const form = new FormData();
    form.append("prompt", request.prompt);
    if (includeFrame) {
      form.append("width", String(request.width));
      form.append("height", String(request.height));
    }
    if (Number.isFinite(request.seed)) {
      form.append("seed", String(Math.trunc(request.seed)));
    }
    return fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}` },
      body: form,
      signal,
    });
  }

  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: request.prompt,
      ...(includeFrame && acceptsDimensions(model)
        ? { width: request.width, height: request.height }
        : {}),
    }),
    signal,
  });
}

async function readImage(response: Response): Promise<ImageResult> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const payload = (await response.json()) as {
      success?: boolean;
      result?: { image?: string } | string;
      errors?: { message?: string }[];
    };

    if (payload.success === false) {
      throw new ProviderError({
        provider: "cloudflare",
        category: "bad_output",
        message: `cloudflare: ${payload.errors?.[0]?.message ?? "request failed"}`,
      });
    }

    const base64 =
      typeof payload.result === "string" ? payload.result : payload.result?.image;
    if (!base64) {
      throw new ProviderError({
        provider: "cloudflare",
        category: "bad_output",
        message: "cloudflare returned no image field.",
      });
    }

    const bytes = Buffer.from(base64, "base64");
    return {
      bytes: new Uint8Array(bytes),
      contentType: sniffType(new Uint8Array(bytes)),
      provider: "cloudflare",
    };
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  return {
    bytes,
    contentType: contentType.startsWith("image/") ? contentType : sniffType(bytes),
    provider: "cloudflare",
  };
}

/**
 * Cloudflare Workers AI. FLUX.2 models use multipart form data; older models
 * use JSON. A FLUX.2 model that is unavailable or refuses the frame retries
 * once on FLUX.1 [schnell] before the router falls over to Pollinations, so a
 * new model never breaks panel reliability.
 */
export function createCloudflareProvider(
  accountId: string,
  apiToken: string,
  model?: string,
): ImageProvider {
  const resolved = model || DEFAULT_CLOUDFLARE_IMAGE_MODEL;

  return {
    name: "cloudflare",
    async generate(request: ImageRequest, signal?: AbortSignal): Promise<ImageResult> {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const urlFor = (name: string) =>
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${name}`;

      let response: Response;
      try {
        response = await callModel(
          urlFor(resolved),
          apiToken,
          resolved,
          request,
          composed,
          true,
        );
        // A model that refuses the frame still draws the panel: ask again
        // without the dimensions before trying another model.
        if (response.status === 400 || response.status === 422) {
          response = await callModel(
            urlFor(resolved),
            apiToken,
            resolved,
            request,
            composed,
            false,
          );
        }
        if (
          usesMultipart(resolved) &&
          [400, 404, 410, 422].includes(response.status)
        ) {
          response = await callModel(
            urlFor(LEGACY_CLOUDFLARE_IMAGE_MODEL),
            apiToken,
            LEGACY_CLOUDFLARE_IMAGE_MODEL,
            request,
            composed,
            false,
          );
        }
      } catch (error) {
        throw new ProviderError({
          provider: "cloudflare",
          category: isAbort(error) ? "timeout" : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new ProviderError({
          provider: "cloudflare",
          category: categoryForStatus(response.status, text),
          message: `cloudflare ${response.status}: ${text.slice(0, 300)}`,
          status: response.status,
        });
      }

      return readImage(response);
    },
  };
}
