/**
 * NDJSON streaming: one JSON object per line. It is simpler to parse than SSE in
 * a fetch reader, and it keeps control frames (meta, canon, done, error) in the
 * same channel as text deltas.
 */

export type SendFrame = (frame: Record<string, unknown>) => void;

export function ndjsonResponse(
  run: (send: SendFrame) => Promise<void>,
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send: SendFrame = (frame) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(frame)}\n`));
        } catch {
          open = false;
        }
      };

      try {
        await run(send);
      } catch (error) {
        console.error("[origin] ai stream failed", error);
        send({ type: "error", code: "server" });
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // Already closed by the client disconnecting.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
