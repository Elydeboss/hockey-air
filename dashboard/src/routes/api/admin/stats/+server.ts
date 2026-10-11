import type { RequestHandler } from './$types';
import { jsonResponse, corsHeaders, handleOptions, getDb } from '$lib/server/cors';

const ADMIN_KEY = process.env.ADMIN_KEY || 'dev-admin-key-123';

function verifyAdminKey(request: Request): boolean {
	return request.headers.get('x-admin-key') === ADMIN_KEY;
}

export const OPTIONS: RequestHandler = (event) => handleOptions(event.request);

export const GET: RequestHandler = async (event) => {
	if (!verifyAdminKey(event.request)) {
		return jsonResponse({ error: 'unauthorized' }, 401, corsHeaders(event.request));
	}
	const db = await getDb();
	const now = new Date();
	const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const daysAgo = (n: number) => new Date(todayStart.getTime() - n * 864e5);

	const [
		// Totals
		totalPageViews,
		todayPageViews,
		totalGames,
		todayGames,
		totalPwaInstalls,
		todayPwaInstalls,
		onlineGames,
		todayOnlineGames,
		errorsToday,
		totalApkDownloads,
		todayApkDownloads,
		// Daily page views (14 days)
		dailyViews,
		// Daily games (14 days)
		dailyGames,
		// Mode distribution
		modeDist,
		// Difficulty distribution
		difficultyDist,
		// Average game duration
		avgDuration,
		// PWA daily events (14 days)
		pwaDaily,
		// FPS trend (last 7 days)
		fpsTrend,
		// Page load times
		loadTimes,
		// WS latency
		latency,
		// Recent 50 errors
		recentErrors,
		// Online games per day (14 days)
		onlineDaily,
		// Average match duration (online)
		avgOnlineDuration
	] = await Promise.all([
		db.collection('page_views').countDocuments(),
		db.collection('page_views').countDocuments({ timestamp: { $gte: todayStart } }),
		db.collection('game_sessions').countDocuments(),
		db.collection('game_sessions').countDocuments({ startedAt: { $gte: todayStart } }),
		db.collection('pwa_events').countDocuments({ eventType: 'installed' }),
		db
			.collection('pwa_events')
			.countDocuments({ eventType: 'installed', timestamp: { $gte: todayStart } }),
		db.collection('game_sessions').countDocuments({ mode: 'online' }),
		db
			.collection('game_sessions')
			.countDocuments({ mode: 'online', startedAt: { $gte: todayStart } }),
		db.collection('client_errors').countDocuments({ timestamp: { $gte: todayStart } }),
		db.collection('apk_downloads').countDocuments(),
		db.collection('apk_downloads').countDocuments({ timestamp: { $gte: todayStart } }),
		db
			.collection('page_views')
			.aggregate([
				{ $match: { timestamp: { $gte: daysAgo(14) } } },
				{
					$group: {
						_id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
						count: { $sum: 1 }
					}
				},
				{ $sort: { _id: 1 } }
			])
			.toArray(),
		db
			.collection('game_sessions')
			.aggregate([
				{ $match: { startedAt: { $gte: daysAgo(14) } } },
				{
					$group: {
						_id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } },
						count: { $sum: 1 }
					}
				},
				{ $sort: { _id: 1 } }
			])
			.toArray(),
		db.collection('game_sessions').aggregate([{ $group: { _id: '$mode', count: { $sum: 1 } } }]).toArray(),
		db
			.collection('game_sessions')
			.aggregate([
				{ $match: { mode: 'ai', difficulty: { $ne: null } } },
				{ $group: { _id: '$difficulty', count: { $sum: 1 } } }
			])
			.toArray(),
		db
			.collection('game_sessions')
			.aggregate([
				{ $match: { durationMs: { $ne: null } } },
				{ $group: { _id: null, avg: { $avg: '$durationMs' }, count: { $sum: 1 } } }
			])
			.toArray(),
		db
			.collection('pwa_events')
			.aggregate([
				{ $match: { timestamp: { $gte: daysAgo(14) } } },
				{
					$group: {
						_id: {
							date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
							type: '$eventType'
						},
						count: { $sum: 1 }
					}
				},
				{ $sort: { '_id.date': 1 } }
			])
			.toArray(),
		db
			.collection('performance_metrics')
			.aggregate([
				{ $match: { metricType: 'fps', timestamp: { $gte: daysAgo(7) } } },
				{
					$group: {
						_id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
						avg: { $avg: '$value' }
					}
				},
				{ $sort: { _id: 1 } }
			])
			.toArray(),
		db
			.collection('performance_metrics')
			.aggregate([
				{ $match: { metricType: 'load_time', timestamp: { $gte: daysAgo(7) } } },
				{ $group: { _id: null, avg: { $avg: '$value' }, count: { $sum: 1 } } }
			])
			.toArray(),
		db
			.collection('performance_metrics')
			.aggregate([
				{ $match: { metricType: 'ws_latency', timestamp: { $gte: daysAgo(7) } } },
				{ $group: { _id: null, avg: { $avg: '$value' }, count: { $sum: 1 } } }
			])
			.toArray(),
		db.collection('client_errors').find().sort({ timestamp: -1 }).limit(50).toArray(),
		db
			.collection('game_sessions')
			.aggregate([
				{ $match: { mode: 'online', startedAt: { $gte: daysAgo(14) } } },
				{
					$group: {
						_id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } },
						count: { $sum: 1 }
					}
				},
				{ $sort: { _id: 1 } }
			])
			.toArray(),
		db
			.collection('game_sessions')
			.aggregate([
				{ $match: { mode: 'online', durationMs: { $ne: null } } },
				{ $group: { _id: null, avg: { $avg: '$durationMs' } } }
			])
			.toArray()
	]);

	return jsonResponse(
		{
			overview: {
				totalPageViews,
				todayPageViews,
				totalGames,
				todayGames,
				totalPwaInstalls,
				todayPwaInstalls,
				onlineGames,
				todayOnlineGames,
				errorsToday,
				totalApkDownloads,
				todayApkDownloads
			},
			dailyViews: fillEmptyDays(dailyViews, 14),
			dailyGames: fillEmptyDays(dailyGames, 14),
			modeDistribution: modeDist.map((m) => ({ mode: m._id, count: m.count })),
			difficultyDistribution: difficultyDist.map((d) => ({
				difficulty: d._id,
				count: d.count
			})),
			avgDuration: avgDuration[0] ? avgDuration[0].avg : 0,
			pwaDaily,
			fpsTrend: fpsTrend.map((f) => ({ date: f._id, avg: Math.round(f.avg) })),
			loadTimes: loadTimes[0] ? Math.round(loadTimes[0].avg) : 0,
			wsLatency: latency[0] ? Math.round(latency[0].avg) : 0,
			recentErrors: recentErrors.slice(0, 50),
			onlineDaily: fillEmptyDays(onlineDaily, 14),
			avgOnlineDuration: avgOnlineDuration[0] ? avgOnlineDuration[0].avg : 0
		},
		200,
		corsHeaders(event.request)
	);
};

/** Daily series arrive sparse — zero-fill so the charts show continuous days. */
function fillEmptyDays(data: { _id: string; count: number }[], days: number) {
	const map = new Map<string, number>();
	for (const d of data) map.set(d._id, d.count);
	const out: { date: string; count: number }[] = [];
	const now = new Date();
	for (let i = days - 1; i >= 0; i--) {
		const d = new Date(now.getTime() - i * 864e5);
		const key = d.toISOString().slice(0, 10);
		out.push({ date: key, count: map.get(key) || 0 });
	}
	return out;
}
