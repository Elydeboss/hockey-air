// Air Hockey client telemetry — plain JS, no build step.
// Loads on the marketing page, the game page, and inside the Android app
// (where build-game.js inlines it). Everything is fire-and-forget: telemetry
// must never break or slow down the game.
(function () {
  "use strict";
  if (window.ahAnalytics) return;

  var qs = new URLSearchParams(window.location.search);
  // ?track= wins so local runs can point at a dev dashboard.
  var TRACK_SERVER = (
    qs.get("track") ||
    (window.env && window.env.TRACK_SERVER) ||
    "https://hockey-air-dashboard.onrender.com"
  ).replace(/\/+$/, "");

  // ─── Ids ────────────────────────────────────────────────────────────
  function uuid() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
  function storeGet(store, key) {
    try {
      return store.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function storeSet(store, key, val) {
    try {
      store.setItem(key, val);
    } catch (e) {}
  }

  var sessionId = storeGet(sessionStorage, "ah_sid");
  if (!sessionId) {
    sessionId = uuid();
    storeSet(sessionStorage, "ah_sid", sessionId);
  }
  var visitorId = storeGet(localStorage, "ah_vid");
  if (!visitorId) {
    visitorId = uuid();
    storeSet(localStorage, "ah_vid", visitorId);
  }

  // ─── Outbox: survives offline stretches (e.g. the APK in airplane mode) ──
  var OUTBOX_KEY = "ah_outbox";
  var OUTBOX_CAP = 50;
  var outbox = [];
  try {
    outbox = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    if (!Array.isArray(outbox)) outbox = [];
  } catch (e) {
    outbox = [];
  }

  function saveOutbox() {
    storeSet(localStorage, OUTBOX_KEY, JSON.stringify(outbox.slice(0, OUTBOX_CAP)));
  }

  function sendNow(type, body) {
    var url = TRACK_SERVER + "/api/track/" + type;
    var payload = JSON.stringify(body);
    // text/plain keeps this a CORS "simple request" — no preflight, and it
    // is the only type navigator.sendBeacon is allowed to send.
    var blob = new Blob([payload], { type: "text/plain" });
    if (navigator.sendBeacon && navigator.sendBeacon(url, blob)) return true;
    try {
      fetch(url, {
        method: "POST",
        body: payload,
        keepalive: true,
        headers: { "Content-Type": "text/plain" }
      }).catch(function () {});
      return true;
    } catch (e) {
      return false;
    }
  }

  var flushTimer = null;
  function flush() {
    flushTimer = null;
    while (outbox.length) {
      var ev = outbox[0];
      // sendBeacon queues and returns synchronously; if it (or fetch) can't,
      // keep the event for the next flush attempt.
      if (!ev._live) {
        ev._live = true;
        sendNow(ev.type, ev.body);
      }
      outbox.shift();
    }
    saveOutbox();
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(flush, 2000);
  }

  function track(type, body) {
    outbox.push({ type: type, body: body, ts: Date.now() });
    if (outbox.length > OUTBOX_CAP) outbox = outbox.slice(-OUTBOX_CAP);
    saveOutbox();
    scheduleFlush();
  }

  window.addEventListener("online", flush);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flush();
  });

  // ─── Auto events ────────────────────────────────────────────────────
  // Page view. Inside the APK the document is loaded from a string, so the
  // URL is meaningless — tag it explicitly instead.
  track("page-view", {
    path: (window.env && window.env.APK) ? "/apk/game" : location.pathname + location.search,
    referrer: document.referrer || "",
    visitorId: visitorId
  });

  // Client errors, capped so a crash loop can't flood the pipeline.
  var errorCount = 0;
  function reportError(message, stack) {
    if (errorCount >= 5) return;
    errorCount++;
    track("error", {
      message: String(message || "").slice(0, 300),
      stack: String(stack || "").slice(0, 1000),
      url: (window.env && window.env.APK) ? "apk" : location.href
    });
  }
  window.addEventListener("error", function (e) {
    reportError(e.message, e.error && e.error.stack);
  });
  window.addEventListener("unhandledrejection", function (e) {
    reportError("unhandledrejection: " + e.reason, e.reason && e.reason.stack);
  });

  // Page load time, once the load event settles.
  window.addEventListener("load", function () {
    setTimeout(function () {
      try {
        var nav = performance.getEntriesByType("navigation")[0];
        var ms = nav
          ? Math.round(nav.loadEventEnd - nav.startTime)
          : Math.round(performance.now());
        if (ms > 0 && isFinite(ms)) {
          track("performance", {
            metricType: "load_time",
            value: ms,
            page: (window.env && window.env.APK) ? "/apk/game" : location.pathname
          });
        }
      } catch (e) {}
    }, 100);
  });

  // FPS: sampled once per session, on the first game start.
  var fpsSent = false;
  function sampleFps() {
    if (fpsSent) return;
    fpsSent = true;
    var frames = 0;
    var t0 = performance.now();
    function tick() {
      frames++;
      var elapsed = performance.now() - t0;
      if (elapsed < 5000) {
        requestAnimationFrame(tick);
      } else {
        var fps = Math.round((frames * 1000) / elapsed);
        track("performance", { metricType: "fps", value: fps, page: "/game" });
      }
    }
    requestAnimationFrame(tick);
  }

  // ─── Game lifecycle (called from game.html) ─────────────────────────
  var gameSeq = 0;
  var currentGame = null;
  var gameStartedAt = 0;

  window.ahAnalytics = {
    trackGameStart: function (kind, meta) {
      meta = meta || {};
      sampleFps();
      gameSeq++;
      currentGame = sessionId + "-g" + gameSeq;
      gameStartedAt = Date.now();
      track("game-start", {
        sessionId: currentGame,
        mode: kind === "online" ? "online" : meta.mode || "ai",
        difficulty: kind === "online" ? null : meta.difficulty || null,
        winningScore: meta.winningScore || 7,
        layout: meta.layout || "vertical",
        startedAt: new Date().toISOString(),
        visitorId: visitorId
      });
    },
    trackGameEnd: function (winner, meta) {
      if (!currentGame) return;
      meta = meta || {};
      track("game-end", {
        sessionId: currentGame,
        endedAt: new Date().toISOString(),
        p1Score: meta.p1Score != null ? meta.p1Score : 0,
        p2Score: meta.p2Score != null ? meta.p2Score : 0,
        winner: winner != null ? winner : -1,
        durationMs: gameStartedAt ? Date.now() - gameStartedAt : 0
      });
      currentGame = null;
    },
    wsLatency: function (ms) {
      if (ms > 0 && isFinite(ms)) {
        track("performance", { metricType: "ws_latency", value: Math.round(ms), page: "/game" });
      }
    }
  };
})();
