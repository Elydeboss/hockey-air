import type { RequestHandler } from './$types';
import { getDb, jsonResponse, corsHeaders, handleOptions } from '$lib/server/cors';
import { readJson, rateLimit, clientKey, tooMany } from '$lib/server/track';

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const POST: RequestHandler = async (event) => {
	if (!rateLimit(`err:${clientKey(event)}`)) return tooMany(event);
	const { message, stack, url } = await readJson(event.request);
	const db = await getDb();
	await db.collection('client_errors').insertOne({
		message: (message as string) || '',
		stack: (stack as string) || '',
		url: (url as string) || '',
		userAgent: event.request.headers.get('user-agent') || '',
		timestamp: new Date()
	});
	return jsonResponse({ ok: true }, 200, corsHeaders(event.request));
};
