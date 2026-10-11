import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions, simpleHash } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

// Recorded by web/server.js every time someone pulls the APK from /download.
export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`apk:${clientKey(event)}`, 10)) return tooMany(event);
	const { version } = await readJson(event.request);
	const db = await getDb();
	await db.collection('apk_downloads').insertOne({
		version: (version as string) || 'unknown',
		userAgent: event.request.headers.get('user-agent') || '',
		ipHash: simpleHash(
			event.request.headers.get('x-forwarded-for') || event.getClientAddress()
		),
		timestamp: new Date()
	});
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
