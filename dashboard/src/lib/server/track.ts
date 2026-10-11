import type { RequestEvent } from '@sveltejs/kit';
import { corsHeaders, jsonResponse } from './cors';

// ─── Per-IP fixed-window rate limit (in-memory) ──────────────────────
const WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();
let lastSweep = 0;

/**
 * Sliding cap per key. Returns false when the caller is over `limit`
 * requests in the current window. Buckets are swept every 5 min so the
 * map cannot grow without bound.
 */
export function rateLimit(key: string, limit = 30): boolean {
	const now = Date.now();
	if (now - lastSweep > 300_000) {
		for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
		lastSweep = now;
	}
	const b = buckets.get(key);
	if (!b || b.resetAt < now) {
		buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
		return true;
	}
	b.count++;
	return b.count <= limit;
}

/** Best-effort client identity: first forwarded hop, else socket address. */
export function clientKey(event: RequestEvent): string {
	return (
		event.request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
		event.getClientAddress()
	);
}

export function tooMany(event: RequestEvent): Response {
	return jsonResponse({ ok: false, error: 'rate limited' }, 429, corsHeaders(event.request));
}

/** Telemetry bodies may arrive as text/plain (sendBeacon) or application/json. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
	try {
		return await request.json();
	} catch {
		return {};
	}
}

/** Shared tail for every track endpoint: insert, then ack with CORS headers.
 *  A failed write must never surface as a client error — telemetry is
 *  fire-and-forget, the game keeps working either way. */
export function trackAck(event: RequestEvent): Response {
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
}
