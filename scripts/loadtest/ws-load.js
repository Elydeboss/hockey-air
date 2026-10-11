// WebSocket load test for the air hockey server.
//
// Opens N paired rooms (create + join), pumps inputs at 30Hz per player, and
// measures how steadily the server streams 60Hz state updates. Run it
// against a local server before deploys, and against production off-peak
// with a modest room count.
//
//   node scripts/loadtest/ws-load.js --url ws://localhost:3000 --rooms 100 --duration 60
//
// ws is resolved from web/node_modules so this runs without its own install.
let WebSocket;
try {
	WebSocket = require('ws');
} catch {
	WebSocket = require('../../web/node_modules/ws');
}

const args = process.argv.slice(2);
function arg(name, fallback) {
	const i = args.indexOf(`--${name}`);
	return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
}

const URL = arg('url', 'ws://localhost:3000');
const ROOMS = parseInt(arg('rooms', '50'), 10);
const DURATION_S = parseInt(arg('duration', '30'), 10);
const INPUT_HZ = 30;

const stats = {
	gaps: [], // ms between state broadcasts, per joined room
	states: 0,
	errors: 0,
	disconnects: 0,
	joined: 0,
	created: 0,
};

function percentile(arr, p) {
	if (!arr.length) return NaN;
	const sorted = [...arr].sort((a, b) => a - b);
	return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function pair(roomsLeft, done) {
	if (roomsLeft === 0) {
		done();
		return;
	}
	const n = ROOMS - roomsLeft;
	const creator = new WebSocket(URL);
	const joiner = new WebSocket(URL);
	let lastStateAt = 0;
	let pendingCode = null;
	let joinerOpen = false;

	const fail = (msg) => {
		stats.errors++;
		console.error(`room ${n}: ${msg}`);
		try { creator.close(); joiner.close(); } catch {}
		pair(roomsLeft - 1, done);
	};

	creator.on('open', () => {
		creator.send(JSON.stringify({ type: 'create_room', winning: 7 }));
	});
	creator.on('error', () => fail('creator connection error'));
	joiner.on('error', () => fail('joiner connection error'));
	joiner.on('open', () => {
		joinerOpen = true;
		if (pendingCode) joiner.send(JSON.stringify({ type: 'join_room', code: pendingCode }));
	});
	creator.on('close', () => { stats.disconnects++; });
	joiner.on('close', () => { stats.disconnects++; });

	creator.on('message', (raw) => {
		const msg = JSON.parse(raw);
		if (msg.type === 'room_created') {
			stats.created++;
			pendingCode = msg.code;
			if (joinerOpen) joiner.send(JSON.stringify({ type: 'join_room', code: pendingCode }));
		}
	});

	joiner.on('message', (raw) => {
		const msg = JSON.parse(raw);
		if (msg.type === 'room_joined') {
			stats.joined++;
			// 30Hz inputs from both players — half the client's real 60Hz
			// cadence is already the worst realistic sustained load.
			const input = { type: 'input', nx: 0.5 + 0.3 * Math.random(), ny: 0.5 };
			const t = setInterval(() => {
				creator.send(JSON.stringify({ ...input, nx: 0.5 + 0.3 * Math.random() }));
				joiner.send(JSON.stringify({ ...input, ny: 0.5 + 0.3 * Math.random() }));
			}, 1000 / INPUT_HZ);
			setTimeout(() => {
				clearInterval(t);
				try { creator.close(); joiner.close(); } catch {}
				pair(roomsLeft - 1, done);
			}, DURATION_S * 1000);
		}
		if (msg.type === 'state') {
			stats.states++;
			const now = Date.now();
			if (lastStateAt) stats.gaps.push(now - lastStateAt);
			lastStateAt = now;
		}
		if (msg.type === 'room_error') fail(`room_error: ${msg.message}`);
	});
}

console.log(`ws-load: ${ROOMS} rooms against ${URL} for ${DURATION_S}s`);
const startedAt = Date.now();

let opened = 0;
const openNext = () => {
	if (opened === ROOMS) return;
	pair(1, () => {});
	opened++;
	// Ramp connections in over ~2s so the handshake itself isn't the test.
	setTimeout(openNext, Math.max(1, 2000 / ROOMS));
};
openNext();

setTimeout(() => {
	const secs = (Date.now() - startedAt) / 1000;
	console.log('──────── results ────────');
	console.log(`rooms created/joined : ${stats.created}/${stats.joined} of ${ROOMS}`);
	console.log(`state updates        : ${stats.states} total, ${(stats.states / secs).toFixed(0)}/s`);
	console.log(`state gap p50/p95/max: ${percentile(stats.gaps, 50).toFixed(1)}ms / ${percentile(stats.gaps, 95).toFixed(1)}ms / ${stats.gaps.length ? Math.max(...stats.gaps) : NaN}ms`);
	console.log(`errors/disconnects   : ${stats.errors}/${stats.disconnects}`);
	const healthy =
		stats.joined === ROOMS &&
		stats.errors === 0 &&
		percentile(stats.gaps, 95) < 50;
	console.log(healthy ? 'PASS' : 'FAIL');
	process.exit(healthy ? 0 : 1);
}, (DURATION_S + 10) * 1000);
