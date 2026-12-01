import { connection } from "next/server";
import { getPosDbSnapshot, subscribePosDb } from "@/lib/server/pos-db";

export async function GET(request: Request) {
  await connection();
  const encoder = new TextEncoder();
  const initialSnapshot = await getPosDbSnapshot();

  let unsubscribe: (() => void) | null = null;
  let heartbeatId: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeatId !== null) {
      clearInterval(heartbeatId);
      heartbeatId = null;
    }
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          cleanup();
        }
      };

      sendEvent("snapshot", initialSnapshot);

      unsubscribe = subscribePosDb((snapshot) => {
        sendEvent("snapshot", snapshot);
      });

      heartbeatId = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          cleanup();
        }
      }, 15_000);

      // On Vercel serverless, close stream cleanly before function timeout so EventSource reconnects without 504 errors
      if (process.env.VERCEL) {
        setTimeout(() => {
          if (closed) return;
          cleanup();
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        }, 45_000);
      }

      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
