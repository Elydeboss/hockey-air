import { MongoClient, type Db } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/air-hockey';

let client: MongoClient | null = null;
let dbPromise: Promise<Db> | null = null;

const DAY = 86400;

/** Indexes + TTLs that keep queries fast and the collections bounded. */
async function ensureIndexes(db: Db): Promise<void> {
	await Promise.all([
		db
			.collection('page_views')
			.createIndexes([
				{ key: { timestamp: -1 } },
				{ key: { timestamp: 1 }, expireAfterSeconds: 90 * DAY }
			]),
		db.collection('game_sessions').createIndexes([
			{ key: { startedAt: -1 } },
			{ key: { mode: 1, startedAt: -1 } },
			{ key: { startedAt: 1 }, expireAfterSeconds: 180 * DAY }
		]),
		db.collection('pwa_events').createIndex({ timestamp: -1 }),
		db.collection('apk_downloads').createIndex({ timestamp: -1 }),
		db
			.collection('performance_metrics')
			.createIndexes([
				{ key: { timestamp: -1 } },
				{ key: { metricType: 1, timestamp: -1 } },
				{ key: { timestamp: 1 }, expireAfterSeconds: 30 * DAY }
			]),
		db
			.collection('client_errors')
			.createIndexes([
				{ key: { timestamp: -1 } },
				{ key: { timestamp: 1 }, expireAfterSeconds: 60 * DAY }
			])
	]);
}

/** Singleton connection — the db name comes from the URI itself. */
export async function getDb(): Promise<Db> {
	if (dbPromise) return dbPromise;
	client = new MongoClient(MONGODB_URI);
	dbPromise = client.connect().then(async (c) => {
		const db = c.db();
		await ensureIndexes(db);
		return db;
	});
	return dbPromise;
}

const allowedOrigins = new Set([
	'http://localhost:3000',
	'http://127.0.0.1:3000',
	'http://localhost:5173',
	'https://hockey-air.onrender.com'
]);

/** CORS headers for the game client; falls back to the prod site origin. */
export function corsHeaders(request: Request): Record<string, string> {
	const origin = request.headers.get('origin') || '';
	const allowed = allowedOrigins.has(origin) ? origin : 'https://hockey-air.onrender.com';
	return {
		'Access-Control-Allow-Origin': allowed,
		'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
		'Access-Control-Max-Age': '86400'
	};
}

export function handleOptions(request: Request): Response {
	return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function jsonResponse(
	data: unknown,
	status = 200,
	extraHeaders: Record<string, string> = {}
): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'Content-Type': 'application/json', ...extraHeaders }
	});
}

/** Stable, non-reversible per-IP tag so counts stay deduplicated without
 *  storing raw addresses. */
export function simpleHash(s: string | null): string {
	if (!s) return 'unknown';
	let hash = 0;
	for (let i = 0; i < s.length; i++) {
		hash = (hash << 5) - hash + s.charCodeAt(i);
		hash |= 0;
	}
	return Math.abs(hash).toString(36);
}
