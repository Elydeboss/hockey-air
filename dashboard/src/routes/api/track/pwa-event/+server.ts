import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`pwa:${clientKey(event)}`)) return tooMany(event);
	const { eventType } = await readJson(event.request);
	const db = await getDb();
	await db.collection('pwa_events').insertOne({
		eventType: (eventType as string) || 'beforeinstallprompt',
		userAgent: event.request.headers.get('user-agent') || '',
		timestamp: new Date()
	});
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
