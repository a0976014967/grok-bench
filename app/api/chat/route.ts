import { NextResponse } from "next/server";
import { MAX_BODY_BYTES, rateLimit, readApiKey, validateChatBody } from "@/lib/proxy-guard";

export const runtime = "nodejs";

const XAI_CHAT_URL = "https://api.x.ai/v1/chat/completions";

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: Request) {
  if (!rateLimit(clientIp(request))) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again in a minute." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request body is too large" }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validated = validateChatBody((parsed ?? {}) as Record<string, unknown>);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const apiKey = readApiKey(request.headers.get("x-xai-key"), process.env.XAI_API_KEY);
  if (!apiKey) {
    return NextResponse.json(
      { error: "Add an xAI API key in Live Mode, or set XAI_API_KEY on the server." },
      { status: 401 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const upstream = await fetch(XAI_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: validated.value.model,
        temperature: validated.value.temperature,
        max_tokens: validated.value.max_tokens,
        stream: validated.value.stream,
        messages: validated.value.messages,
        response_format: validated.value.response_format,
      }),
      signal: controller.signal,
    });

    if (validated.value.stream) {
      if (!upstream.ok || !upstream.body) {
        const detail = await safeError(upstream);
        return NextResponse.json({ error: detail }, { status: upstream.status || 502 });
      }
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const payload = await upstream.text();
    return new Response(payload, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      { error: aborted ? "The Grok API request timed out." : "Unable to reach the Grok API." },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function safeError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: { message?: string } | string };
    if (typeof payload.error === "string") return payload.error;
    if (payload.error?.message) return payload.error.message;
  } catch {
    // fall through
  }
  return `Grok API error (${response.status})`;
}
