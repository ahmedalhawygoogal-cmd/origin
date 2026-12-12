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
 * FLUX.1 [schnell] has no size parameter: its schema rejects `width` and
 * `height` outright (`additionalProperties: false`), so sending them is a 400
 * for every panel. Newer Cloudflare image models do take the frame, so the
 * dimensions are sent only where the model accepts them.
 */
function acceptsDimensions(model: string): boolean {
  return !/flux-1-schnell/i.test(model);
}

/**
 * Flux takes `prompt`, `width` and `height` (multiples of 8, up to 2048). A
 * rejected frame is a normal failure: the router moves to Hugging Face or
 * Pollinations, so the writer still gets a panel at the chosen aspect. The
 * answer comes back as base64 JPEG under a `result.image` field, not as PNG,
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
      const withFrame = acceptsDimensions(resolved);

      const call = (frame: boolean) =>
        fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: request.prompt,
            ...(frame
              ? { width: request.width, height: request.height }
              : {}),
          }),
          signal: composed,
        });

      let response: Response;
      try {
        response = await call(withFrame);
        // A model that refuses the frame still draws the panel: ask again
        // without the dimensions before handing over to the next provider.
        if (withFrame && (response.status === 400 || response.status === 422)) {
          response = await call(false);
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
        contentType: contentType.startsWith("image/")
          ? contentType
          : sniffType(bytes),
        provider: "cloudflare",
      };
    },
  };
}
