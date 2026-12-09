import {
  ProviderError,
  type ImageProvider,
  type ImageRequest,
  type ImageResult,
} from "../types";
import { isAbort } from "./openaiCompat";

const TIMEOUT_MS = 90_000;

/**
 * Pollinations needs no key, so it is the guaranteed last resort: if Cloudflare
 * is unconfigured, out of neurons or rate limited, a scene still gets an image.
 */
export function createPollinationsProvider(seedDefault = 7): ImageProvider {
  return {
    name: "pollinations",
    async generate(request: ImageRequest, signal?: AbortSignal): Promise<ImageResult> {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;

      const prompt = request.prompt.slice(0, 1800);
      const url =
        `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
        `?width=${request.width}&height=${request.height}` +
        `&seed=${request.seed || seedDefault}&nologo=true&model=flux&referrer=origin.studio`;

      let response: Response;
      try {
        response = await fetch(url, { signal: composed });
      } catch (error) {
        throw new ProviderError({
          provider: "pollinations",
          category: isAbort(error) ? "timeout" : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new ProviderError({
          provider: "pollinations",
          category: response.status === 429 ? "rate_limit" : "server",
          message: `pollinations ${response.status}: ${text.slice(0, 200)}`,
          status: response.status,
        });
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.startsWith("image/")) {
        throw new ProviderError({
          provider: "pollinations",
          category: "bad_output",
          message: `pollinations returned ${contentType || "no content type"}`,
        });
      }

      const bytes = new Uint8Array(await response.arrayBuffer());
      return { bytes, contentType, provider: "pollinations" };
    },
  };
}
