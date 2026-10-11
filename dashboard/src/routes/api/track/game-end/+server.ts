import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`ge:${clientKey(event)}`)) return tooMany(event);
	const body = await readJson(event.request);
	const db = await getDb();
	const result = await db.collection('game_sessions').updateOne(
		{ sessionId: (body.sessionId as string) || '' },
		{
			$set: {
				endedAt: new Date((body.endedAt as string) || Date.now()),
				p1Score: (body.p1Score as number) ?? 0,
				p2Score: (body.p2Score as number) ?? 0,
				winner: (body.winner as number) ?? -1,
				durationMs: (body.durationMs as number) ?? 0
			}
		}
	);
	if (result.matchedCount === 0) {
		return jsonResponse({ ok: false, error: 'session not found' }, 404, corsHeaders(event.request));
	}
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
