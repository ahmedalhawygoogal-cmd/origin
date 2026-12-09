import {
  ProviderError,
  categoryForStatus,
  type ImageProvider,
  type ImageRequest,
  type ImageResult,
} from "../types";
import { isAbort } from "./openaiCompat";

export const DEFAULT_CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const TIMEOUT_MS = 90_000;

/**
 * Cloudflare Workers AI. The same endpoint answers either JSON with a base64
 * image or raw bytes, depending on the model, so both shapes are accepted.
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

      const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${resolved}`;

      let response: Response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: request.prompt,
            width: request.width,
            height: request.height,
          }),
          signal: composed,
        });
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
          contentType: "image/png",
          provider: "cloudflare",
        };
      }

      const bytes = new Uint8Array(await response.arrayBuffer());
      return {
        bytes,
        contentType: contentType.startsWith("image/") ? contentType : "image/png",
        provider: "cloudflare",
      };
    },
  };
}
