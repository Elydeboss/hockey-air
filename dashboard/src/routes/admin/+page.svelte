<script>
	import { onMount } from 'svelte';
	import Chart from 'chart.js/auto';

	let apiKeyInput = $state('');
	let adminKey = $state('');
	let authenticated = $state(false);
	let loading = $state(false);
	let loginError = $state('');
	let stats = $state(null);
	let activeSection = $state('');

	const SECTIONS = [
		{ key: 'views', icon: '👁️', label: 'Page Views' },
		{ key: 'games', icon: '🎮', label: 'Games' },
		{ key: 'online', icon: '🌐', label: 'Online Multiplayer' },
		{ key: 'pwa', icon: '📲', label: 'PWA' },
		{ key: 'perf', icon: '⚡', label: 'Performance' },
		{ key: 'errors', icon: '⚠️', label: 'Errors' }
	];

	let viewsCanvas;
	let gamesModeCanvas;
	let gamesDiffCanvas;
	let onlineCanvas;
	let pwaCanvas;
	let perfCanvas;
	let errorsCanvas;
	let charts = [];

	onMount(() => {
		const saved = sessionStorage.getItem('ah_admin_key');
		if (saved) {
			adminKey = saved;
			authenticated = true;
			fetchStats(saved);
		}
		return () => destroyCharts();
	});

	function destroyCharts() {
		for (const c of charts) c.destroy();
		charts = [];
	}

	function baseOptions(title) {
		return {
			responsive: true,
			maintainAspectRatio: false,
			plugins: {
				legend: { labels: { color: '#ccc', font: { size: 11 } } },
				title: { display: true, text: title, color: '#aaa', font: { size: 13, weight: '400' } }
			},
			scales: {
				y: {
					beginAtZero: true,
					grid: { color: 'rgba(255,255,255,0.05)' },
					ticks: { color: '#888', font: { size: 10 } }
				},
				x: {
					grid: { display: false },
					ticks: { color: '#888', font: { size: 10 } }
				}
			}
		};
	}

	function rebuildCharts() {
		destroyCharts();
		if (!stats) return;

		if (activeSection === 'views' && viewsCanvas) {
			charts.push(
				new Chart(viewsCanvas, {
					type: 'line',
					data: {
						labels: stats.dailyViews.map((d) => shortDate(d.date)),
						datasets: [
							{
								label: 'Page Views',
								data: stats.dailyViews.map((d) => d.count),
								borderColor: '#00fff7',
								backgroundColor: 'rgba(0,255,247,0.1)',
								fill: true,
								tension: 0.3,
								pointRadius: 3
							}
						]
					},
					options: baseOptions('Page Views (14 days)')
				})
			);
		}

		if (activeSection === 'games' && gamesModeCanvas && gamesDiffCanvas) {
			const modeColors = { ai: '#00fff7', '2p': '#ff00ff', online: '#39ff14' };
			charts.push(
				new Chart(gamesModeCanvas, {
					type: 'doughnut',
					data: {
						labels: stats.modeDistribution.map((m) => m.mode),
						datasets: [
							{
								data: stats.modeDistribution.map((m) => m.count),
								backgroundColor: stats.modeDistribution.map(
									(m) => modeColors[m.mode] || '#ff6b35'
								),
								borderWidth: 0
							}
						]
					},
					options: {
						responsive: true,
						maintainAspectRatio: false,
						plugins: { legend: { labels: { color: '#ccc', font: { size: 12 } } } }
					}
				})
			);
			const order = ['easy', 'medium', 'hard', 'pro'];
			const barColors = ['#00fff7', '#39ff14', '#ff6b35', '#ff00ff'];
			const byDiff = Object.fromEntries(
				stats.difficultyDistribution.map((d) => [d.difficulty, d.count])
			);
			charts.push(
				new Chart(gamesDiffCanvas, {
					type: 'bar',
					data: {
						labels: order,
						datasets: [
							{
								label: 'Games',
								data: order.map((k) => byDiff[k] || 0),
								backgroundColor: barColors,
								borderRadius: 4
							}
						]
					},
					options: baseOptions('Difficulty Preference')
				})
			);
		}

		if (activeSection === 'online' && onlineCanvas) {
			charts.push(
				new Chart(onlineCanvas, {
					type: 'bar',
					data: {
						labels: stats.onlineDaily.map((d) => shortDate(d.date)),
						datasets: [
							{
								label: 'Games',
								data: stats.onlineDaily.map((d) => d.count),
								backgroundColor: '#ff00ff',
								borderRadius: 4
							}
						]
					},
					options: baseOptions('Online Games (14 days)')
				})
			);
		}

		if (activeSection === 'pwa' && pwaCanvas) {
			const dates = [...new Set(stats.pwaDaily.map((p) => p._id.date))].sort();
			const byType = (type) =>
				dates.map((d) => stats.pwaDaily.find((p) => p._id.date === d && p._id.type === type)?.count || 0);
			const installed = byType('installed');
			let running = 0;
			charts.push(
				new Chart(pwaCanvas, {
					type: 'line',
					data: {
						labels: dates.map(shortDate),
						datasets: [
							{
								label: 'Prompted',
								data: byType('beforeinstallprompt'),
								borderColor: '#ff6b35',
								tension: 0.3,
								pointRadius: 2
							},
							{
								label: 'Installed',
								data: installed,
								borderColor: '#39ff14',
								tension: 0.3,
								pointRadius: 2
							},
							{
								label: 'Cumulative',
								data: installed.map((v) => (running += v)),
								borderColor: '#00fff7',
								borderDash: [5, 5],
								tension: 0.3,
								pointRadius: 2
							}
						]
					},
					options: baseOptions('PWA Events (14 days)')
				})
			);
		}

		if (activeSection === 'perf' && perfCanvas) {
			charts.push(
				new Chart(perfCanvas, {
					type: 'line',
					data: {
						labels: stats.fpsTrend.map((f) => shortDate(f.date)),
						datasets: [
							{
								label: 'Avg FPS',
								data: stats.fpsTrend.map((f) => f.avg),
								borderColor: '#39ff14',
								backgroundColor: 'rgba(57,255,20,0.1)',
								fill: true,
								tension: 0.3,
								pointRadius: 3
							}
						]
					},
					options: {
						...baseOptions('Average FPS (7 days)'),
						scales: {
							...baseOptions('').scales,
							y: {
								min: 0,
								max: 60,
								grid: { color: 'rgba(255,255,255,0.05)' },
								ticks: { color: '#888', font: { size: 10 } }
							}
						}
					}
				})
			);
		}

		if (activeSection === 'errors' && errorsCanvas) {
			const byDay = {};
			for (const e of stats.recentErrors) {
				const d = new Date(e.timestamp).toISOString().slice(0, 10);
				byDay[d] = (byDay[d] || 0) + 1;
			}
			const days = Object.keys(byDay).sort();
			charts.push(
				new Chart(errorsCanvas, {
					type: 'bar',
					data: {
						labels: days.map(shortDate),
						datasets: [
							{
								label: 'Errors',
								data: days.map((d) => byDay[d]),
								backgroundColor: '#ff4444',
								borderRadius: 4
							}
						]
					},
					options: baseOptions('Client Errors')
				})
			);
		}
	}

	function toggle(key) {
		activeSection = activeSection === key ? '' : key;
		setTimeout(rebuildCharts, 50);
	}

	async function fetchStats(key) {
		loading = true;
		try {
			const res = await fetch('/api/admin/stats', { headers: { 'X-Admin-Key': key } });
			if (res.status === 401) {
				logout();
				return;
			}
			stats = await res.json();
		} catch {
			// network hiccup — keep whatever we had
		} finally {
			loading = false;
		}
	}

	async function login() {
		const key = apiKeyInput.trim();
		if (!key) return;
		loginError = '';
		loading = true;
		try {
			const res = await fetch('/api/admin/stats', { headers: { 'X-Admin-Key': key } });
			if (res.status === 401) {
				loginError = 'Invalid key — try again';
				return;
			}
			adminKey = key;
			sessionStorage.setItem('ah_admin_key', key);
			stats = await res.json();
			authenticated = true;
		} catch {
			loginError = 'Could not reach the server';
		} finally {
			loading = false;
		}
	}

	function logout() {
		sessionStorage.removeItem('ah_admin_key');
		adminKey = '';
		apiKeyInput = '';
		authenticated = false;
		stats = null;
		activeSection = '';
		destroyCharts();
	}

	function fmtDuration(ms) {
		if (ms == null) return 'N/A';
		const s = Math.round(ms / 1000);
		return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
	}

	function shortDate(iso) {
		const [, m, d] = iso.split('-');
		return `${+m}/${+d}`;
	}

	function errTime(ts) {
		return new Date(ts).toLocaleTimeString();
	}
</script>

<svelte:head>
	<title>Air Hockey — Admin Dashboard</title>
</svelte:head>

{#if !authenticated}
	<div class="login-wrap">
		<div class="login-card">
			<h1>🔐 Admin Dashboard</h1>
			<p class="login-sub">Enter your API key to continue</p>
			<input
				type="password"
				placeholder="API Key"
				bind:value={apiKeyInput}
				onkeydown={(e) => e.key === 'Enter' && login()}
			/>
			<button class="unlock" onclick={login} disabled={loading}>
				{loading ? '…' : 'Unlock'}
			</button>
			{#if loginError}
				<p class="login-error">{loginError}</p>
			{/if}
		</div>
	</div>
{:else}
	<div class="app">
		<header>
			<h1>📊 Air Hockey Dashboard</h1>
			<button class="logout" onclick={logout}>Logout</button>
		</header>

		{#if loading && !stats}
			<div class="spinner"></div>
			<p class="loading-text">Loading dashboard...</p>
		{:else if stats}
			<section class="overview-grid">
				<button class="card" onclick={() => toggle('views')}>
					<span class="card-label">Page Views</span>
					<span class="card-value">{stats.overview.todayPageViews}</span>
					<span class="card-sub">today · {stats.overview.totalPageViews} total</span>
				</button>
				<button class="card" onclick={() => toggle('games')}>
					<span class="card-label">Games Played</span>
					<span class="card-value">{stats.overview.todayGames}</span>
					<span class="card-sub">today · {stats.overview.totalGames} total</span>
				</button>
				<button class="card" onclick={() => toggle('pwa')}>
					<span class="card-label">PWA Installs</span>
					<span class="card-value">{stats.overview.todayPwaInstalls}</span>
					<span class="card-sub">today · {stats.overview.totalPwaInstalls} total</span>
				</button>
				<button class="card" onclick={() => toggle('online')}>
					<span class="card-label">Online Games</span>
					<span class="card-value">{stats.overview.todayOnlineGames}</span>
					<span class="card-sub">today · {stats.overview.onlineGames} total</span>
				</button>
				<button class="card" onclick={() => toggle('errors')}>
					<span class="card-label">Errors Today</span>
					<span class="card-value err">{stats.overview.errorsToday}</span>
					<span class="card-sub">client-side</span>
				</button>
				<button class="card" onclick={() => toggle('')}>
					<span class="card-label">APK Downloads</span>
					<span class="card-value">{stats.overview.todayApkDownloads}</span>
					<span class="card-sub">today · {stats.overview.totalApkDownloads} total</span>
				</button>
			</section>

			<div class="charts-grid">
				<section class="section">
					<button class="section-header" onclick={() => toggle('views')}>
						<h2>👁️ Page Views</h2>
						<span class="toggle-hint">{activeSection === 'views' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'views' ? 'block' : 'none'}>
						<canvas bind:this={viewsCanvas} style="height:260px"></canvas>
					</div>
				</section>

				<section class="section">
					<button class="section-header" onclick={() => toggle('games')}>
						<h2>🎮 Games</h2>
						<span class="toggle-hint">{activeSection === 'games' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'games' ? 'block' : 'none'}>
						<div class="chart-row">
							<canvas bind:this={gamesModeCanvas} style="height:220px"></canvas>
							<canvas bind:this={gamesDiffCanvas} style="height:220px"></canvas>
						</div>
						<div class="stat-row">
							Avg Duration: <strong>{fmtDuration(stats.avgDuration)}</strong>
						</div>
					</div>
				</section>

				<section class="section">
					<button class="section-header" onclick={() => toggle('online')}>
						<h2>🌐 Online Multiplayer</h2>
						<span class="toggle-hint">{activeSection === 'online' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'online' ? 'block' : 'none'}>
						<canvas bind:this={onlineCanvas} style="height:260px"></canvas>
						<div class="stat-row">
							Avg Match Duration: <strong>{fmtDuration(stats.avgOnlineDuration)}</strong>
						</div>
					</div>
				</section>

				<section class="section">
					<button class="section-header" onclick={() => toggle('pwa')}>
						<h2>📲 PWA</h2>
						<span class="toggle-hint">{activeSection === 'pwa' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'pwa' ? 'block' : 'none'}>
						<canvas bind:this={pwaCanvas} style="height:260px"></canvas>
					</div>
				</section>

				<section class="section">
					<button class="section-header" onclick={() => toggle('perf')}>
						<h2>⚡ Performance</h2>
						<span class="toggle-hint">{activeSection === 'perf' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'perf' ? 'block' : 'none'}>
						<canvas bind:this={perfCanvas} style="height:260px"></canvas>
						<div class="stat-row">
							Avg Page Load: <strong>{stats.loadTimes}ms</strong>
							&nbsp;·&nbsp; Avg WS Latency: <strong>{stats.wsLatency}ms</strong>
						</div>
					</div>
				</section>

				<section class="section">
					<button class="section-header" onclick={() => toggle('errors')}>
						<h2>⚠️ Errors</h2>
						<span class="toggle-hint">{activeSection === 'errors' ? '−' : '+'}</span>
					</button>
					<div class="section-body" style:display={activeSection === 'errors' ? 'block' : 'none'}>
						<canvas bind:this={errorsCanvas} style="height:200px"></canvas>
						<div class="err-table-wrap">
							<table>
								<thead>
									<tr>
										<th>Time</th>
										<th>Message</th>
										<th>URL</th>
									</tr>
								</thead>
								<tbody>
									{#each stats.recentErrors as e (e._id)}
										<tr>
											<td class="err-time">{errTime(e.timestamp)}</td>
											<td class="err-msg" title={e.stack}>{e.message}</td>
											<td class="err-url">{e.url || '—'}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				</section>
			</div>
		{/if}
	</div>
{/if}

<style>
	:global(body) {
		margin: 0;
		background: #0a0a0f;
		color: #e0e0e0;
		font-family:
			-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
	}

	/* ─── Login ─── */
	.login-wrap {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		background: #0a0a0f;
	}
	.login-card {
		background: #12121a;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 10px;
		padding: 40px;
		width: 320px;
		text-align: center;
	}
	.login-card h1 {
		margin: 0 0 6px;
		font-size: 22px;
		font-weight: 500;
		color: #00fff7;
	}
	.login-sub {
		margin: 0 0 24px;
		color: #888;
		font-size: 13px;
	}
	.login-card input {
		width: 100%;
		box-sizing: border-box;
		background: #0a0a0f;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 6px;
		color: #e0e0e0;
		padding: 12px 14px;
		font-size: 14px;
		outline: none;
		margin-bottom: 14px;
	}
	.login-card input:focus {
		border-color: rgba(0, 255, 247, 0.5);
	}
	.unlock {
		width: 100%;
		background: #00fff7;
		color: #000;
		border: none;
		border-radius: 6px;
		padding: 12px;
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.unlock:hover {
		background: #00d5cc;
	}
	.login-error {
		color: #ff4444;
		font-size: 13px;
		margin: 14px 0 0;
	}

	/* ─── Shell ─── */
	.app {
		max-width: 1100px;
		margin: 0 auto;
		padding: 24px 16px 48px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 20px;
	}
	header h1 {
		margin: 0;
		font-size: 22px;
		font-weight: 500;
		color: #00fff7;
	}
	.logout {
		background: transparent;
		border: 1px solid rgba(255, 255, 255, 0.15);
		color: #aaa;
		border-radius: 6px;
		padding: 8px 16px;
		cursor: pointer;
		font-size: 13px;
	}
	.logout:hover {
		border-color: rgba(0, 255, 247, 0.4);
		color: #00fff7;
	}

	.spinner {
		width: 40px;
		height: 40px;
		margin: 80px auto 12px;
		border: 3px solid rgba(255, 255, 255, 0.08);
		border-top-color: #00fff7;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.loading-text {
		text-align: center;
		color: #888;
		font-size: 13px;
	}

	/* ─── Overview cards ─── */
	.overview-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 12px;
		margin-bottom: 20px;
	}
	.card {
		background: #12121a;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 10px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		cursor: pointer;
		text-align: left;
		font: inherit;
		color: inherit;
	}
	.card:hover {
		border-color: rgba(0, 255, 247, 0.3);
	}
	.card-label {
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		color: #888;
	}
	.card-value {
		font-size: 28px;
		font-weight: 600;
		color: #00fff7;
	}
	.card-value.err {
		color: #ff4444;
	}
	.card-sub {
		font-size: 11px;
		color: #555;
	}

	/* ─── Sections ─── */
	.charts-grid {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.section {
		background: #12121a;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 10px;
		overflow: hidden;
	}
	.section-header {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: transparent;
		border: none;
		padding: 14px 16px;
		cursor: pointer;
		font: inherit;
		color: inherit;
	}
	.section-header h2 {
		margin: 0;
		font-size: 15px;
		font-weight: 500;
	}
	.section-header:hover .toggle-hint {
		color: #00fff7;
	}
	.toggle-hint {
		color: #666;
		font-size: 18px;
	}
	.section-body {
		padding: 4px 16px 16px;
	}
	.chart-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
	}
	@media (max-width: 700px) {
		.chart-row {
			grid-template-columns: 1fr;
		}
	}
	.stat-row {
		margin-top: 12px;
		color: #888;
		font-size: 13px;
	}
	.stat-row strong {
		color: #e0e0e0;
	}

	/* ─── Errors table ─── */
	.err-table-wrap {
		max-height: 300px;
		overflow-y: auto;
		margin-top: 12px;
		border: 1px solid rgba(255, 255, 255, 0.05);
		border-radius: 6px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}
	th {
		text-align: left;
		padding: 8px 10px;
		color: #888;
		font-weight: 500;
		text-transform: uppercase;
		font-size: 10px;
		letter-spacing: 0.5px;
		position: sticky;
		top: 0;
		background: #12121a;
	}
	td {
		padding: 7px 10px;
		border-top: 1px solid rgba(255, 255, 255, 0.04);
	}
	.err-time {
		color: #888;
		white-space: nowrap;
	}
	.err-msg {
		color: #f66;
		max-width: 380px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.err-url {
		color: #555;
		max-width: 200px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
