import {
  ProviderError,
  categoryForStatus,
  type ImageProvider,
  type ImageRequest,
  type ImageResult,
} from "../types";
import { isAbort } from "./openaiCompat";

/**
 * Hugging Face Inference Providers, running Stable Diffusion 3 Medium.
 *
 * It sits between Cloudflare and Pollinations: Cloudflare is fastest but can
 * reject a non-square frame, and Pollinations is the keyless last resort. The
 * router falls over on any failure, so a 400 here never fails the request.
 *
 * `black-forest-labs/FLUX.1-schnell` now answers 410 Gone on `hf-inference`:
 * its only live providers are fal-ai and wavespeed, so it is gone from this
 * endpoint. SD3 Medium is the only text-to-image model the live API lists as
 * `live` on `hf-inference`. Its "gated auto" licence still needs one click of
 * "Agree" on the model page for the account behind the token.
 *
 * The body is the text-to-image shape (`inputs` plus `parameters`), and the
 * answer is raw image bytes. The timeout matches the other image providers.
 */

export const HUGGINGFACE_IMAGE_MODEL =
  "stabilityai/stable-diffusion-3-medium-diffusers";
const DEFAULT_ENDPOINT = `https://router.huggingface.co/hf-inference/models/${HUGGINGFACE_IMAGE_MODEL}`;
const TIMEOUT_MS = 90_000;
const MAX_PROMPT = 1800;
const RETRY_DELAY_MS = 1_500;

/** Schnell-style models finish in four steps; SD3 Medium needs its full pass. */
function stepsFor(model: string): number {
  return /schnell|turbo|lcm|lightning|flash/i.test(model) ? 4 : 28;
}

/** Waits, and wakes early if the caller or the budget aborts the request. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

export function createHuggingFaceProvider(apiKey: string, model?: string): ImageProvider {
  const resolved = model || HUGGINGFACE_IMAGE_MODEL;
  const endpoint =
    process.env.HUGGINGFACE_IMAGE_ENDPOINT ||
    DEFAULT_ENDPOINT.replace(HUGGINGFACE_IMAGE_MODEL, resolved);

  return {
    name: "huggingface",
    async generate(request: ImageRequest, signal?: AbortSignal): Promise<ImageResult> {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;

      /** `frame` false drops the size, for models that reject fixed pixels. */
      const call = (frame: boolean) =>
        fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            Accept: "image/png",
          },
          body: JSON.stringify({
            inputs: request.prompt.slice(0, MAX_PROMPT),
            parameters: {
              ...(frame
                ? { width: request.width, height: request.height }
                : {}),
              num_inference_steps: stepsFor(resolved),
              seed: request.seed,
            },
          }),
          signal: composed,
        });

      let response: Response;
      try {
        response = await call(true);
        // A rejected frame is not a rejected panel: retry once without it.
        if (response.status === 400 || response.status === 422) {
          response = await call(false);
        }
        // Cold start: an idle model answers 503 while it loads. One short wait,
        // then one more try with the same budget; after that the router fails
        // over to Pollinations instead of stalling the writer.
        if (response.status === 503) {
          await sleep(RETRY_DELAY_MS, composed);
          if (!composed.aborted) response = await call(true);
        }
      } catch (error) {
        throw new ProviderError({
          provider: "huggingface",
          category: isAbort(error) ? "timeout" : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new ProviderError({
          provider: "huggingface",
          category: categoryForStatus(response.status, text),
          message: `huggingface ${response.status}: ${text.slice(0, 300)}`,
          status: response.status,
        });
      }

      const contentType = response.headers.get("content-type") ?? "";
      // A JSON body is an error or a "model is loading" notice, never an image.
      if (!contentType.startsWith("image/")) {
        const detail = await response.text().catch(() => "");
        throw new ProviderError({
          provider: "huggingface",
          category: "bad_output",
          message: `huggingface returned ${contentType || "no content type"}: ${detail.slice(0, 200)}`,
        });
      }

      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength === 0) {
        throw new ProviderError({
          provider: "huggingface",
          category: "bad_output",
          message: "huggingface returned an empty image.",
        });
      }

      return {
        bytes,
        contentType: contentType.includes("jpeg")
          ? "image/jpeg"
          : contentType.includes("webp")
            ? "image/webp"
            : "image/png",
        provider: "huggingface",
      };
    },
  };
}
