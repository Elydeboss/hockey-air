import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions, simpleHash } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`pv:${clientKey(event)}`)) return tooMany(event);
	const { path, referrer } = await readJson(event.request);
	const db = await getDb();
	await db.collection('page_views').insertOne({
		path: (path as string) || '/',
		referrer: (referrer as string) || '',
		userAgent: event.request.headers.get('user-agent') || '',
		ipHash: simpleHash(
			event.request.headers.get('x-forwarded-for') || event.getClientAddress()
		),
		timestamp: new Date()
	});
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
