import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`gs:${clientKey(event)}`)) return tooMany(event);
	const body = await readJson(event.request);
	const db = await getDb();
	await db.collection('game_sessions').insertOne({
		sessionId: (body.sessionId as string) || '',
		mode: (body.mode as string) || 'ai',
		difficulty: (body.difficulty as string) || null,
		winningScore: (body.winningScore as number) || 7,
		layout: (body.layout as string) || 'vertical',
		startedAt: new Date((body.startedAt as string) || Date.now()),
		endedAt: null,
		p1Score: null,
		p2Score: null,
		winner: null,
		durationMs: null
	});
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
