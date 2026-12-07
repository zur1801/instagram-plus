// ==UserScript==
// @name         Instagram Plus — seekbar, embed link, download, copy image
// @namespace    igplus.local
// @version      1.5.3
// @description  Firefox-style seekbar on Instagram videos, buttons next to Share (embed link, download, copy image), and sort any profile's reels by views/likes/comments.
// @match        https://www.instagram.com/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// @sandbox      raw
// @homepageURL  https://github.com/zur1801/instagram-plus
// @updateURL    https://raw.githubusercontent.com/zur1801/instagram-plus/main/instagram-plus.user.js
// @downloadURL  https://raw.githubusercontent.com/zur1801/instagram-plus/main/instagram-plus.user.js
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  if (window.__igPlusLoaded) return;
  window.__igPlusLoaded = true;

  /* ================================================================== *
   * Settings
   * ================================================================== */

  // Domains that turn instagram.com links into Discord/Telegram-friendly embeds.
  // These services come and go: right-click the link button to switch or enter your own.
  const HOST_PRESETS = [
    'kkinstagram.com',
    'vxinstagram.com',
    'instagramez.com',
    'kirkstagram.com',
    'www.instagram.com', // plain link, no embed fix
  ];
  const HOST_KEY = 'igplus-embed-host';
  const getHost = () => {
    try { return localStorage.getItem(HOST_KEY) || HOST_PRESETS[0]; } catch { return HOST_PRESETS[0]; }
  };
  const setHost = (h) => { try { localStorage.setItem(HOST_KEY, h); } catch { /* ignore */ } };

  // aria-label of Instagram's Share/Send icon in several UI languages.
  const SHARE_LABEL_RE = /^(share|share post|send post|teilen|beitrag teilen|partager|compartir|condividi|compartilhar|partilhar|udostępnij|поделиться|paylaş|delen|dela|del|jaa|sdílet|megosztás|distribuie|bagikan|chia sẻ|แชร์|シェア|공유|分享|共享|مشاركة|שיתוף|शेयर करें)$/i;

  /* ================================================================== *
   * Styles (no innerHTML anywhere: Instagram may enforce Trusted Types)
   * ================================================================== */

  const style = document.createElement('style');
  style.id = 'igplus-style';
  style.textContent = `
    .igp-seek{position:absolute;left:0;right:0;bottom:0;height:28px;z-index:5;cursor:pointer;pointer-events:auto;
      touch-action:none;user-select:none;-webkit-user-select:none}
    .igp-seek.igp-hidden{display:none}
    .igp-bg{position:absolute;left:0;right:0;bottom:0;height:64px;pointer-events:none;opacity:0;
      background:linear-gradient(to top,rgba(0,0,0,.6),rgba(0,0,0,0));transition:opacity .15s}
    .igp-track{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.3);
      transition:left .12s,right .12s,bottom .12s,height .12s,border-radius .12s}
    .igp-buf,.igp-play{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:inherit}
    .igp-buf{background:rgba(255,255,255,.45)}
    .igp-play{background:#fff}
    .igp-thumb{position:absolute;top:50%;left:0;width:13px;height:13px;margin:-6.5px 0 0 -6.5px;border-radius:50%;
      background:#fff;box-shadow:0 0 4px rgba(0,0,0,.5);transform:scale(0);transition:transform .12s}
    .igp-time{position:absolute;right:12px;bottom:24px;color:#fff;pointer-events:none;opacity:0;transition:opacity .15s;
      font:600 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;
      text-shadow:0 1px 2px rgba(0,0,0,.7)}
    .igp-tip{position:absolute;bottom:24px;left:0;transform:translateX(-50%);padding:4px 6px;border-radius:4px;
      background:rgba(0,0,0,.85);color:#fff;pointer-events:none;opacity:0;white-space:nowrap;
      font:600 11px/1 system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
    .igp-seek.igp-active .igp-bg,.igp-seek.igp-active .igp-time{opacity:1}
    .igp-seek.igp-active .igp-track{left:12px;right:12px;bottom:10px;height:5px;border-radius:3px}
    .igp-seek.igp-active .igp-thumb{transform:scale(1)}
    .igp-seek.igp-hover .igp-tip{opacity:1}
    .igp-seek.igp-hover .igp-time{opacity:0}
    .igp-seek.igp-drag .igp-thumb{transform:scale(1.15)}

    .igp-btn{cursor:pointer}
    .igp-btn.igp-busy{opacity:.45;pointer-events:none}
    .igp-btn.igp-off{display:none!important}

    .igp-toast{position:fixed;left:50%;bottom:32px;transform:translate(-50%,12px);z-index:2147483647;
      padding:10px 16px;border-radius:8px;background:rgba(38,38,38,.96);color:#fff;opacity:0;pointer-events:none;
      font:500 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35);
      transition:opacity .18s,transform .18s;max-width:90vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .igp-toast.igp-show{opacity:1;transform:translate(-50%,0)}
    .igp-toast small{display:block;opacity:.7;font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis}

    .igp-menu{position:fixed;z-index:2147483647;min-width:220px;padding:6px;border-radius:10px;
      background:rgb(38,38,38);color:#f5f5f5;box-shadow:0 6px 24px rgba(0,0,0,.45);
      font:14px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif}
    .igp-menu-title{padding:6px 10px 8px;font-size:12px;opacity:.65}
    .igp-menu button{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:6px;
      background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
    .igp-menu button:hover{background:rgba(255,255,255,.1)}
    .igp-menu .igp-check{width:14px;display:inline-block}
  `;
  (document.head || document.documentElement).appendChild(style);

  /* ================================================================== *
   * Small helpers
   * ================================================================== */

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const fmt = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const ss = String(sec).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };

  const div = (cls, parent) => {
    const d = document.createElement('div');
    d.className = cls;
    if (parent) parent.appendChild(d);
    return d;
  };

  // Instagram delegates events at the React root; stop ours from reaching it
  // (otherwise clicking the seekbar would also pause/like/open the post).
  const SWALLOW = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
    'touchstart', 'touchend', 'contextmenu'];
  const swallow = (el) => SWALLOW.forEach((t) => el.addEventListener(t, (e) => e.stopPropagation()));

  let toastEl, toastTimer;
  function toast(msg, sub) {
    if (!toastEl) {
      toastEl = div('igp-toast');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      toastEl.appendChild(s);
    }
    toastEl.classList.add('igp-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('igp-show'), 2600);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* ignore */ }
      ta.remove();
      return ok;
    }
  }

  // In a Firefox extension content script, content.fetch runs as the page (cookies, origin).
  const pageFetch = (typeof content !== 'undefined' && content && typeof content.fetch === 'function')
    ? content.fetch.bind(content)
    : window.fetch.bind(window);

  async function fetchBlob(url) {
    let lastErr;
    for (const f of [window.fetch.bind(window), pageFetch]) {
      try {
        const r = await f(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (r.ok) return await r.blob();
        lastErr = new Error('HTTP ' + r.status);
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('fetch failed');
  }

  /* ================================================================== *
   * Hydration guard
   *
   * On a fresh page load Instagram ships server-rendered HTML that React later
   * "hydrates". If React finds foreign nodes in there (our seekbar/buttons) it
   * throws the subtree away and re-renders it — which recreates the <video> and
   * restarts the reel. So only touch elements React has already claimed: those
   * carry a __reactFiber$… property. (Fallback: after a while, allow anyway.)
   * ================================================================== */

  const BOOT = performance.now();
  function reactOwned(el) {
    if (!el) return false;
    const raw = el.wrappedJSObject || el; // Firefox content scripts see page expandos via wrappedJSObject
    try {
      for (const k of Object.keys(raw)) if (k.startsWith('__reactFiber$')) return true;
    } catch { /* ignore */ }
    return false;
  }
  const safeToTouch = (el) => reactOwned(el) || performance.now() - BOOT > 12000;

  /* ================================================================== *
   * Restart guard
   *
   * When a reel link is opened, Instagram first plays the reel in a placeholder
   * player, then (once its reels-feed query returns, often seconds later) throws
   * that player away and renders the real feed with brand-new <video> elements,
   * which start again from 0:00. We remember where the placeholder was and seek
   * the replacement there as soon as its metadata loads, before it even starts,
   * so it buffers the right spot instead of restarting.
   * ================================================================== */

  let navPath = location.pathname;
  let navAt = performance.now();
  let handoff = null; // { t, path, at, rect }
  const lastPlay = new WeakMap(); // video -> { t, at, path, rect }

  function checkNav() {
    if (location.pathname !== navPath) {
      navPath = location.pathname;
      navAt = performance.now();
      handoff = null;
    }
  }

  function noteLost(video) {
    checkNav();
    const s = lastPlay.get(video);
    lastPlay.delete(video);
    const now = performance.now();
    if (!s || s.t < 0.5 || now - s.at > 1500 || s.path !== location.pathname || now - navAt > 15000) return;
    handoff = { t: s.t, path: s.path, at: now, rect: s.rect };
  }

  // Is the new video sitting where the old one was? (the feed preloads many
  // other reels at the same moment; only the one in the same spot is "ours")
  function sameSpot(video, rect) {
    if (!rect) return false;
    const r = video.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return r.width > 0 && cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom;
  }

  function maybeRestore(video) {
    checkNav();
    if (!handoff) return;
    if (handoff.path !== location.pathname || performance.now() - handoff.at > 6000) { handoff = null; return; }
    if (!isFinite(video.duration)) return;
    // Seek early (still paused, right after metadata) if it's in the same spot;
    // otherwise wait until it's the one that actually starts playing.
    if (video.paused && !sameSpot(video, handoff.rect)) return;
    if (video.currentTime < handoff.t - 0.3 && handoff.t < video.duration - 0.5) {
      video.currentTime = handoff.t;
    }
    handoff = null;
  }

  function guardVideo(video) {
    video.addEventListener('timeupdate', () => {
      if (!video.paused && video.isConnected) {
        const r = video.getBoundingClientRect();
        lastPlay.set(video, {
          t: video.currentTime, at: performance.now(), path: location.pathname,
          rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        });
      }
    });
    video.addEventListener('emptied', () => noteLost(video)); // same element reloaded
    video.addEventListener('playing', () => maybeRestore(video));
    video.addEventListener('loadedmetadata', () => maybeRestore(video));
  }

  /* ================================================================== *
   * Seekbar
   * ================================================================== */

  const bars = new WeakMap(); // video -> bar element
  const seenVideos = new Set();

  // Instagram stacks invisible full-size layers on top of videos. Put the bar into the
  // topmost layer covering the video's bottom edge so it's actually reachable.
  function pickHost(video) {
    const r = video.getBoundingClientRect();
    if (r.width < 140 || r.height < 100 || r.bottom <= 0 || r.top >= innerHeight) return null;
    const x = r.left + r.width / 2;
    const y = Math.min(r.bottom, innerHeight) - 8;
    if (x < 0 || x > innerWidth) return null;
    const top = document.elementFromPoint(x, y);
    if (!top) return null;
    if (top.closest('.igp-seek')) return 'keep';
    if (top === video || top.contains(video)) return video.parentElement;
    let host = null;
    for (let n = top; n && n !== document.body && !n.contains(video); n = n.parentElement) {
      const nr = n.getBoundingClientRect();
      if (Math.abs(nr.left - r.left) <= 3 && Math.abs(nr.right - r.right) <= 3 &&
          nr.bottom >= y && nr.height >= r.height * 0.4) host = n;
    }
    return host; // null = something unrelated (dialog, menu) is covering it: leave bar alone
  }

  function placeBar(video, el) {
    const host = pickHost(video);
    let target = host === 'keep' ? el.parentElement : host;
    if (!target) target = el.parentElement || video.parentElement;
    if (!target || el.parentElement === target) return;
    if (!safeToTouch(target) || !safeToTouch(video)) return;
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    target.appendChild(el);
  }

  function createBar(video) {
    const el = div('igp-seek igp-hidden');
    el.__igpVideo = video;
    div('igp-bg', el);
    const track = div('igp-track', el);
    const buf = div('igp-buf', track);
    const play = div('igp-play', track);
    const thumb = div('igp-thumb', track);
    const time = div('igp-time', el);
    const tip = div('igp-tip', el);
    swallow(el);

    let dragging = false;
    let pendingFrac = null; // shown while dragging, before the seek lands
    let seekRaf = 0;
    let raf = 0;

    const render = () => {
      const d = video.duration;
      const ok = isFinite(d) && d > 0 && video.clientWidth >= 140;
      el.classList.toggle('igp-hidden', !ok);
      if (!ok) return;
      const t = pendingFrac != null ? pendingFrac * d : video.currentTime;
      const p = clamp(t / d, 0, 1) * 100;
      play.style.width = p + '%';
      thumb.style.left = p + '%';
      let bEnd = 0;
      const b = video.buffered;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= video.currentTime + 0.5) bEnd = Math.max(bEnd, b.end(i));
      }
      buf.style.width = clamp(bEnd / d, 0, 1) * 100 + '%';
      time.textContent = `${fmt(t)} / ${fmt(d)}`;
    };

    const tick = () => {
      render();
      raf = !video.paused && el.isConnected ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    ['play', 'playing', 'pause', 'timeupdate', 'seeked', 'progress', 'loadedmetadata', 'durationchange', 'emptied']
      .forEach((t) => video.addEventListener(t, kick));
    el.__igpKick = kick;

    const fracAt = (e) => {
      const r = track.getBoundingClientRect();
      return r.width ? clamp((e.clientX - r.left) / r.width, 0, 1) : 0;
    };

    const seekTo = (f) => {
      pendingFrac = f;
      render();
      if (seekRaf) return;
      seekRaf = requestAnimationFrame(() => {
        seekRaf = 0;
        if (pendingFrac == null || !isFinite(video.duration)) return;
        video.currentTime = pendingFrac * video.duration;
      });
    };

    const showTip = (e) => {
      const d = video.duration;
      if (!isFinite(d)) return;
      const r = el.getBoundingClientRect();
      tip.textContent = fmt(fracAt(e) * d);
      tip.style.left = clamp(e.clientX - r.left, tip.offsetWidth / 2 + 4, r.width - tip.offsetWidth / 2 - 4) + 'px';
    };

    el.addEventListener('pointerenter', () => el.classList.add('igp-active', 'igp-hover'));
    el.addEventListener('pointerleave', () => {
      el.classList.remove('igp-hover');
      if (!dragging) el.classList.remove('igp-active');
    });
    el.addEventListener('pointermove', (e) => {
      showTip(e);
      if (dragging) seekTo(fracAt(e));
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.classList.add('igp-drag', 'igp-active');
      seekTo(fracAt(e));
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('igp-drag');
      if (!el.matches(':hover')) el.classList.remove('igp-active', 'igp-hover');
      // let the queued seek land, then follow the video again
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!dragging) { pendingFrac = null; kick(); }
      }));
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('lostpointercapture', endDrag);

    return el;
  }

  function updateSeekbars() {
    checkNav();
    // videos React removed: remember where they were, drop their bars
    for (const video of seenVideos) {
      if (video.isConnected) continue;
      seenVideos.delete(video);
      noteLost(video);
      const el = bars.get(video);
      if (el) el.remove();
    }
    for (const el of document.querySelectorAll('.igp-seek')) {
      if (!el.__igpVideo || !el.__igpVideo.isConnected) el.remove();
    }
    for (const video of document.querySelectorAll('video')) {
      let el = bars.get(video);
      if (!el) {
        el = createBar(video);
        bars.set(video, el);
        seenVideos.add(video);
        guardVideo(video);
        maybeRestore(video); // it may already be playing by the time we see it
      }
      placeBar(video, el);
      el.__igpKick();
    }
  }

  /* ================================================================== *
   * Post / media lookup
   * ================================================================== */

  const POST_RE = /\/(p|reels?|tv)\/([A-Za-z0-9_-]{5,})/;
  function parsePost(href) {
    const m = POST_RE.exec(href || '');
    if (!m || m[2] === 'audio') return null;
    return { kind: m[1].startsWith('reel') ? 'reel' : 'p', code: m[2] };
  }

  const isMediaImg = (img) => img.clientWidth >= 200 && img.clientHeight >= 150;

  // The element holding one post: its <article> in the feed, or the smallest
  // ancestor of the action buttons that also contains the media (reels, post modal).
  function findScope(node) {
    const art = node.closest('article');
    if (art) return art;
    for (let n = node.parentElement, i = 0; n && n !== document.body && i < 30; n = n.parentElement, i++) {
      if (n.querySelector('video')) return n;
      for (const img of n.querySelectorAll('img')) if (isMediaImg(img)) return n;
      if (n.getAttribute('role') === 'dialog') break; // don't leak out of the post popup
    }
    return null;
  }

  // On-screen area of an element after clipping by the viewport and by every
  // overflow-hidden ancestor (that's how carousels hide the other slides).
  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    let L = Math.max(r.left, 0), T = Math.max(r.top, 0);
    let R = Math.min(r.right, innerWidth), B = Math.min(r.bottom, innerHeight);
    for (let n = el.parentElement; n && n !== document.body && R > L && B > T; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const nr = n.getBoundingClientRect();
        L = Math.max(L, nr.left); T = Math.max(T, nr.top);
        R = Math.min(R, nr.right); B = Math.min(B, nr.bottom);
      }
    }
    return Math.max(0, R - L) * Math.max(0, B - T);
  }

  function resolvePost(scope) {
    if (scope) {
      for (const a of scope.querySelectorAll('a[href]')) {
        const p = parsePost(a.getAttribute('href'));
        if (p) return p;
      }
    }
    // Reels viewer / post modal: the URL tracks the visible post.
    return parsePost(location.pathname);
  }

  // The video/image currently shown in the post (handles carousels).
  function visibleMedia(scope) {
    if (!scope) return null;
    const vids = [...scope.querySelectorAll('video')];
    const imgs = [...scope.querySelectorAll('img')].filter(isMediaImg);
    let best = null, bestArea = 0;
    for (const m of imgs) {
      const a = visibleArea(m);
      if (a > bestArea) { best = m; bestArea = a; }
    }
    // A video post may show a poster <img> stacked on the video: prefer the video.
    for (const v of vids) {
      const a = visibleArea(v);
      if (a > 0 && a >= bestArea * 0.5) { best = v; bestArea = a; }
    }
    return best || vids[0] || imgs[0] || null;
  }

  function bestImgSrc(img) {
    let best = img.currentSrc || img.src, bestW = 0;
    for (const part of (img.getAttribute('srcset') || '').split(',')) {
      const [u, w] = part.trim().split(/\s+/);
      const n = parseInt(w, 10);
      if (u && n > bestW) { best = u; bestW = n; }
    }
    return best;
  }

  const fileKey = (url) => {
    try { return new URL(url, location.href).pathname.split('/').pop().replace(/\.\w+$/, ''); } catch { return ''; }
  };

  const SC_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function shortcodeToId(code) {
    let id = 0n;
    for (const ch of code.slice(0, 11)) {
      const i = SC_ALPHA.indexOf(ch);
      if (i < 0) return null;
      id = id * 64n + BigInt(i);
    }
    return id.toString();
  }

  let appIdCache;
  function appId() {
    if (appIdCache) return appIdCache;
    for (const s of document.scripts) {
      const m = /"X-IG-App-ID":"(\d+)"|"APP_ID":"(\d+)"|"appId":"(\d+)"/.exec(s.textContent);
      if (m) return (appIdCache = m[1] || m[2] || m[3]);
    }
    return (appIdCache = '936619743392459'); // Instagram web app id
  }

  const infoCache = new Map();
  async function fetchInfo(mediaId) {
    const r = await pageFetch(`https://www.instagram.com/api/v1/media/${mediaId}/info/`, {
      credentials: 'include',
      headers: { 'X-IG-App-ID': appId(), 'X-Requested-With': 'XMLHttpRequest', Accept: '*/*' },
    });
    if (!r.ok) throw new Error('info API HTTP ' + r.status);
    const j = await r.json();
    if (!j.items || !j.items[0]) throw new Error('info API: no items');
    return j.items[0];
  }
  function mediaInfo(code) {
    if (infoCache.has(code)) return infoCache.get(code);
    const p = (async () => {
      try {
        return await fetchInfo(shortcodeToId(code));
      } catch (e) {
        // Fallback: scrape the numeric media id from the post page.
        const html = await (await pageFetch(`https://www.instagram.com/p/${code}/`, { credentials: 'include' })).text();
        const m = /"media_id":"(\d+)"|instagram:\/\/media\?id=(\d+)/.exec(html);
        if (!m) throw e;
        return await fetchInfo(m[1] || m[2]);
      }
    })();
    infoCache.set(code, p);
    p.catch(() => infoCache.delete(code));
    return p;
  }

  // Pick the carousel item matching what's on screen.
  function pickItem(info, vis) {
    if (!info.carousel_media || !info.carousel_media.length) return { m: info, i: -1 };
    const items = info.carousel_media.map((m, i) => ({ m, i }));
    if (vis && vis.tagName === 'VIDEO') {
      const vids = items.filter((x) => x.m.video_versions && x.m.video_versions.length);
      if (vids.length) {
        const d = vis.duration;
        return isFinite(d)
          ? vids.reduce((a, b) => (Math.abs((b.m.video_duration || 0) - d) < Math.abs((a.m.video_duration || 0) - d) ? b : a))
          : vids[0];
      }
    } else if (vis && vis.tagName === 'IMG') {
      const keys = new Set([fileKey(vis.currentSrc || vis.src), fileKey(bestImgSrc(vis))]);
      const hit = items.find((x) => (x.m.image_versions2?.candidates || []).some((c) => keys.has(fileKey(c.url))));
      if (hit) return hit;
    }
    return items[0];
  }

  const mediaUrl = (m) => m.video_versions?.[0]?.url || m.image_versions2?.candidates?.[0]?.url || null;

  const EXT = { 'video/mp4': 'mp4', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png', 'image/heic': 'heic' };
  async function saveUrl(url, name) {
    try {
      const blob = await fetchBlob(url);
      const ext = EXT[blob.type] || (blob.type.startsWith('video/') ? 'mp4' : 'jpg');
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `${name}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
      toast('Downloaded', a.download);
    } catch (e) {
      console.warn('[Instagram Plus] direct download failed, opening in a new tab', e);
      window.open(url, '_blank', 'noopener');
      toast('Opened in a new tab', 'Right-click → Save as… to keep it');
    }
  }

  /* ================================================================== *
   * Button actions
   * ================================================================== */

  async function actionLink(btn) {
    const post = resolvePost(findScope(btn));
    if (!post) { toast('Could not find the link for this post'); return false; }
    const url = `https://${getHost()}/${post.kind}/${post.code}/`;
    if (!(await copyText(url))) { toast('Copy failed', url); return false; }
    toast('Embed link copied', url);
    return true;
  }

  async function actionDownload(btn) {
    const scope = findScope(btn);
    const post = resolvePost(scope);
    const vis = visibleMedia(scope);
    let url = null;
    let name = `instagram_${post ? post.code : Date.now()}`;
    if (post) {
      try {
        const info = await mediaInfo(post.code);
        const { m, i } = pickItem(info, vis);
        url = mediaUrl(m);
        name = `${info.user?.username || 'instagram'}_${post.code}${i >= 0 ? '_' + (i + 1) : ''}`;
      } catch (e) {
        console.warn('[Instagram Plus] media info lookup failed', e);
      }
    }
    if (!url && vis) {
      if (vis.tagName === 'IMG') url = bestImgSrc(vis);
      else if (vis.src && !vis.src.startsWith('blob:')) url = vis.src;
    }
    if (!url) { toast('Could not find the media URL', 'Instagram API lookup failed — see console'); return false; }
    await saveUrl(url, name);
    return true;
  }

  async function toPng(blob) {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close && bmp.close();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/png'));
  }

  async function actionCopyImage(btn) {
    const vis = visibleMedia(findScope(btn));
    if (!vis || vis.tagName !== 'IMG') { toast('No image on screen for this post'); return false; }
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      toast('Your browser does not support copying images');
      return false;
    }
    const png = fetchBlob(bestImgSrc(vis)).then(toPng);
    try {
      // Passing the promise keeps the click's user activation alive (needed by Chrome).
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    } catch {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await png })]);
      } catch (e) {
        console.warn('[Instagram Plus] copy image failed', e);
        toast('Copy image failed', String(e.message || e));
        return false;
      }
    }
    toast('Image copied to clipboard');
    return true;
  }

  /* ================================================================== *
   * Buttons cloned from Instagram's own Share button
   * ================================================================== */

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    link: [['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
      ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }]],
    download: [['path', { d: 'M12 3.5v12' }], ['path', { d: 'M7 10.5l5 5 5-5' }], ['path', { d: 'M4 16.5v3a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-3' }]],
    copyImage: [['rect', { x: '8', y: '8', width: '13', height: '13', rx: '2' }],
      ['path', { d: 'M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3' }],
      ['path', { d: 'M8 18l4-4 3 3 2-2 4 4' }]],
    check: [['path', { d: 'M4 12.5l5 5L20 6.5' }]],
    error: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  };

  function makeIcon(template, shapes, label) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    for (const a of ['class', 'width', 'height', 'role', 'style']) {
      if (template && template.hasAttribute(a)) svg.setAttribute(a, template.getAttribute(a));
    }
    if (!svg.hasAttribute('width')) { svg.setAttribute('width', '24'); svg.setAttribute('height', '24'); }
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-label', label);
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = label;
    svg.appendChild(title);
    for (const [tag, attrs] of shapes) {
      const s = document.createElementNS(SVG_NS, tag);
      for (const k in attrs) s.setAttribute(k, attrs[k]);
      s.setAttribute('stroke', 'currentColor');
      s.setAttribute('stroke-width', '2');
      s.setAttribute('stroke-linecap', 'round');
      s.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(s);
    }
    return svg;
  }

  const BUTTONS = [
    { key: 'link', icon: 'link', label: 'Copy embed link', title: 'Copy embed link (right-click: choose embed site)', run: actionLink, menu: true },
    { key: 'download', icon: 'download', label: 'Download', title: 'Download video / image', run: actionDownload },
    { key: 'copy', icon: 'copyImage', label: 'Copy image', title: 'Copy image to clipboard', run: actionCopyImage, imageOnly: true },
  ];

  function cloneSlot(slot, def) {
    const clone = slot.cloneNode(true); // cloneNode doesn't carry React's handlers
    clone.classList.add('igp-btn', 'igp-btn-' + def.key);
    for (const n of [clone, ...clone.querySelectorAll('*')]) {
      n.removeAttribute('id');
      n.removeAttribute('href');
      if (n.hasAttribute('aria-label')) n.setAttribute('aria-label', def.label);
    }
    const svgs = clone.querySelectorAll('svg');
    const tpl = svgs[0];
    svgs.forEach((s, i) => { if (i) s.remove(); });
    const icon = makeIcon(tpl, ICONS[def.icon], def.label);
    if (tpl) tpl.replaceWith(icon); else clone.prepend(icon);

    // Share may show a count under it; blank it (like Save / More, which have none).
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (!walker.currentNode.parentNode.closest('svg')) texts.push(walker.currentNode);
    texts.forEach((t) => { t.nodeValue = ''; });

    clone.setAttribute('title', def.title);
    if (!clone.hasAttribute('tabindex')) clone.setAttribute('tabindex', '0');
    swallow(clone);

    let resetTimer;
    const flash = (ok) => {
      const cur = clone.querySelector('svg');
      cur.replaceWith(makeIcon(cur, ICONS[ok ? 'check' : 'error'], def.label));
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        const c = clone.querySelector('svg');
        if (c) c.replaceWith(makeIcon(c, ICONS[def.icon], def.label));
      }, 1500);
    };

    clone.addEventListener('click', async (e) => {
      e.preventDefault();
      if (clone.classList.contains('igp-busy')) return;
      clone.classList.add('igp-busy');
      let ok = false;
      try { ok = await def.run(clone); } catch (err) { console.error('[Instagram Plus]', err); toast('Something went wrong', String(err.message || err)); }
      clone.classList.remove('igp-busy');
      flash(ok);
    });
    clone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clone.click(); }
    });
    clone.addEventListener('contextmenu', (e) => {
      if (!def.menu) return;
      e.preventDefault();
      openHostMenu(e.clientX, e.clientY);
    });
    return clone;
  }

  // From the Share <svg>, climb to the element that is one "slot" in the action list.
  function findActionSlot(svg) {
    let item = svg.closest('[role="button"], button, a');
    if (!item) return null;
    for (let i = 0; i < 6 && item.parentElement; i++) {
      const p = item.parentElement;
      let others = 0;
      for (const c of p.children) if (c !== item && c.querySelector('svg')) others++;
      if (others >= 2) return item;
      item = p;
    }
    return null;
  }

  function updateButtons() {
    for (const svg of document.querySelectorAll('svg[aria-label]')) {
      if (!SHARE_LABEL_RE.test(svg.getAttribute('aria-label').trim())) continue;
      if (svg.closest('.igp-btn, .igp-menu')) continue;
      const slot = findActionSlot(svg);
      if (!slot || !slot.parentElement || slot.classList.contains('igp-btn')) continue;
      if (!safeToTouch(slot) || !safeToTouch(slot.parentElement)) continue; // wait for hydration
      const scope = findScope(slot);
      if (!scope) continue; // not a post (e.g. some random share icon)

      // Insert missing buttons right after Share, in order. Because they live in
      // Instagram's own action column, they move with it (comments panel, resize…).
      let anchor = slot;
      for (const def of BUTTONS) {
        let btn = slot.parentElement.querySelector(':scope > .igp-btn-' + def.key);
        if (!btn) {
          btn = cloneSlot(slot, def);
          anchor.after(btn);
        }
        anchor = btn;
        if (def.imageOnly) {
          const vis = visibleMedia(scope);
          btn.classList.toggle('igp-off', !(vis && vis.tagName === 'IMG'));
        }
      }
    }
  }

  /* ================================================================== *
   * Embed-domain picker (right-click the link button)
   * ================================================================== */

  let menuEl;
  const closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
  function openHostMenu(x, y) {
    closeMenu();
    const current = getHost();
    menuEl = div('igp-menu');
    div('igp-menu-title', menuEl).textContent = 'Embed link domain';
    const add = (label, checked, fn) => {
      const b = document.createElement('button');
      const c = document.createElement('span');
      c.className = 'igp-check';
      c.textContent = checked ? '✓' : '';
      b.append(c, document.createTextNode(label));
      b.addEventListener('click', () => { fn(); closeMenu(); });
      menuEl.appendChild(b);
    };
    const hosts = HOST_PRESETS.includes(current) ? HOST_PRESETS : [...HOST_PRESETS, current];
    for (const h of hosts) {
      add(h === 'www.instagram.com' ? 'instagram.com (no embed fix)' : h, h === current, () => {
        setHost(h);
        toast('Embed links now use', h);
      });
    }
    add('Custom…', false, () => {
      const v = prompt('Domain to use instead of instagram.com (e.g. kkinstagram.com):', current);
      if (!v) return;
      const h = v.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (h) { setHost(h); toast('Embed links now use', h); }
    });
    swallow(menuEl);
    document.body.appendChild(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = clamp(x, 8, innerWidth - r.width - 8) + 'px';
    menuEl.style.top = clamp(y, 8, innerHeight - r.height - 8) + 'px';
  }
  document.addEventListener('pointerdown', (e) => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }, true);

  /* ================================================================== *
   * Profile reels sorter
   *
   * Instagram's website has no "sort by views". On profile pages we add a
   * "Sort reels" button that pulls the profile's whole reels list (with view /
   * like / comment counts) from Instagram's own web API, page by page, and shows
   * it sorted in our own panel. The panel lives outside Instagram's React tree,
   * so Instagram's markup changes can't break it.
   * ================================================================== */

  const sortCss = document.createElement('style');
  sortCss.textContent = `
    .igp-sort-fab{position:fixed;right:20px;bottom:20px;z-index:2147483600;display:flex;align-items:center;gap:8px;
      padding:10px 16px;border:0;border-radius:999px;background:#0095f6;color:#fff;cursor:pointer;
      font:600 14px/1 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)}
    .igp-sort-fab:hover{background:#1877f2}
    .igp-sort-fab svg{width:16px;height:16px}
    .igp-sort-overlay{position:fixed;inset:0;z-index:2147483640;background:rgba(0,0,0,.72);display:flex;
      align-items:center;justify-content:center;font:14px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif}
    .igp-sort-panel{width:min(1180px,calc(100vw - 32px));height:calc(100vh - 48px);background:#121212;color:#f5f5f5;
      border-radius:12px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.6)}
    .igp-sort-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 16px;border-bottom:1px solid #262626}
    .igp-sort-title{font-weight:700;font-size:16px;margin-right:auto}
    .igp-sort-head select,.igp-sort-head button{font:inherit;color:#f5f5f5;background:#262626;border:1px solid #363636;
      border-radius:8px;padding:7px 10px;cursor:pointer}
    .igp-sort-head button:hover,.igp-sort-head select:hover{background:#303030}
    .igp-sort-head .igp-sort-x{border:0;background:none;font-size:22px;line-height:1;padding:2px 6px}
    .igp-sort-status{color:#a8a8a8;font-size:13px;font-variant-numeric:tabular-nums}
    .igp-sort-status.igp-err{color:#ff6b6b}
    .igp-sort-grid{flex:1 1 0;min-height:0;overflow:auto;padding:12px;display:grid;gap:8px;align-content:start;
      grid-template-columns:repeat(auto-fill,minmax(170px,1fr));grid-auto-rows:max-content}
    .igp-tile{position:relative;display:block;height:auto;min-height:0;align-self:start;border-radius:6px;overflow:hidden;
      background:#262626;color:#fff;text-decoration:none}
    .igp-tile::before{content:"";display:block;padding-top:177.78%} /* 9:16 box that always takes up its height */
    .igp-tile img{position:absolute;inset:0;width:100%!important;height:100%!important;max-width:none;object-fit:cover;
      display:block;transition:transform .2s}
    .igp-tile:hover img{transform:scale(1.04)}
    .igp-tile-rank{position:absolute;top:6px;left:6px;padding:2px 7px;border-radius:999px;background:rgba(0,0,0,.65);
      font-weight:700;font-size:12px}
    .igp-tile-pin{position:absolute;top:6px;right:6px;font-size:12px}
    .igp-tile-info{position:absolute;left:0;right:0;bottom:0;padding:26px 8px 7px;
      background:linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,0));font-size:12px;font-variant-numeric:tabular-nums}
    .igp-tile-views{font-size:15px;font-weight:700}
    .igp-tile-meta{display:flex;flex-wrap:wrap;gap:2px 9px;opacity:.85;margin-top:2px}
    .igp-sort-empty{grid-column:1/-1;text-align:center;color:#a8a8a8;padding:60px 0}
  `;
  (document.head || document.documentElement).appendChild(sortCss);

  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === 'class') el.className = props[k];
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), props[k]);
      else if (k in el && typeof props[k] !== 'string') el[k] = props[k];
      else el.setAttribute(k, props[k]);
    }
    for (const c of kids.flat()) if (c != null) el.append(c);
    return el;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
  const num = (n) => (n == null || n < 0 ? '—' : compact.format(n));

  const RESERVED = new Set(['explore', 'reels', 'reel', 'p', 'tv', 'direct', 'accounts', 'stories', 'about', 'legal',
    'developer', 'web', 'emails', 'challenge', 'session', 'topics', 'your_activity', 'ar', 'lite', 'create', 'api',
    'graphql', 'ajax', 'static', 'oauth', 'privacy', 'terms', 'locations', 'nametag', 'directory', 'qr', 'threads',
    'meta-verified', 'notifications', 'settings', 'audio', 'popular']);

  function profileUser() {
    const m = /^\/([A-Za-z0-9._]{1,30})\/(?:reels\/|tagged\/|saved\/)?$/.exec(location.pathname);
    if (!m || RESERVED.has(m[1].toLowerCase())) return null;
    const u = m[1];
    const tabs = document.querySelector(`a[href="/${u}/reels/"], a[href="/${u}/tagged/"]`);
    if (tabs || document.title.includes(`(@${u})`)) return u;
    return null;
  }

  /* ---------- capture Instagram's own profile-grid GraphQL queries ----------
   * Instagram's REST profile endpoints refuse browser calls, but its web client
   * loads the Reels tab / posts grid via GraphQL. We watch the page's requests
   * (script runs at document-start in the page), recognise any response holding
   * a paginated list of media (edges[].node.media.code + page_info) — whatever
   * Instagram currently calls the field — keep that request as a template per
   * profile, and replay it with the next cursor.
   */
  const NET = { users: new Map(), subs: new Set(), fields: new Set(), mediaUrls: new Set(), seen: { xhr: 0, fetch: 0, gql: 0, media: 0 } };
  const netUser = (u) => {
    u = u.toLowerCase();
    if (!NET.users.has(u)) NET.users.set(u, { name: u, items: new Map(), tpl: {}, pg: {} });
    return NET.users.get(u);
  };
  const notifyNet = () => NET.subs.forEach((f) => { try { f(); } catch { /* */ } });
  try { window.__igPlusNet = NET; } catch { /* */ } // for debugging in the console

  const CURSOR_VARS = ['after', 'cursor', 'max_id', 'end_cursor'];
  const parseVars = (body) => { try { return JSON.parse(new URLSearchParams(body).get('variables') || 'null'); } catch { return null; } };
  const cursorVar = (vars) => (vars && CURSOR_VARS.find((k) => k in vars)) || 'after';
  const nodeMedia = (e) => e && e.node && (e.node.media || (e.node.code ? e.node : null));
  const isVideo = (m) => m.media_type === 2 || m.product_type === 'clips' || !!m.video_versions;

  // Find every paginated media list in a GraphQL payload: [{ key, conn }]
  function mediaConnections(obj, key = '', out = [], depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 40) return out;
    if (Array.isArray(obj.edges) && obj.page_info && obj.edges.slice(0, 3).some((e) => { const m = nodeMedia(e); return m && m.code; })) {
      out.push({ key, conn: obj });
      return out;
    }
    for (const k in obj) mediaConnections(obj[k], Array.isArray(obj) ? key : k, out, depth + 1);
    return out;
  }

  function ingestConn(key, conn, req, ownRec) {
    let medias = conn.edges.map(nodeMedia).filter((m) => m && m.code);
    let rec = ownRec;
    if (!rec) {
      // owner = most common username on the page (collabs can mix in others)
      const counts = new Map();
      for (const m of medias) { const u = (m.user || m.owner || {}).username; if (u) counts.set(u, (counts.get(u) || 0) + 1); }
      const top = [...counts].sort((a, b) => b[1] - a[1])[0];
      if (!top) return;
      rec = netUser(top[0]);
    }
    NET.seen.media++;
    medias = medias.filter(isVideo); // keep reels/videos only (the posts grid also has photos)
    for (const m of medias) rec.items.set(m.code, m);

    const vars = req ? parseVars(req.body) : null;
    if (req && vars && !ownRec) rec.tpl[key] = { url: req.url, body: req.body, headers: { ...req.headers } };
    const pg = rec.pg[key] || (rec.pg[key] = { cursor: null, hasNext: true, started: false });
    const after = vars ? (vars[cursorVar(vars)] ?? null) : null;
    // advance only along the chain (Instagram may re-fetch page 1 later)
    if (ownRec || !pg.started || after === pg.cursor) {
      pg.cursor = (conn.page_info && conn.page_info.end_cursor) || null;
      pg.hasNext = !!(conn.page_info && conn.page_info.has_next_page);
      pg.started = true;
    }
    notifyNet();
  }

  function parseChunks(text) {
    const out = [];
    text = String(text).replace(/^\s*for\s*\(;;\);/, '');
    for (const chunk of text.split(/\r?\n(?=\s*\{)/)) {
      try { out.push(JSON.parse(chunk)); } catch { /* */ }
    }
    return out;
  }

  function ingestPayload(payloads, req) {
    NET.seen.gql++;
    for (const j of payloads) {
      if (j && j.data && typeof j.data === 'object') for (const k of Object.keys(j.data)) NET.fields.add(k);
      for (const { key, conn } of mediaConnections(j && j.data ? j.data : j)) ingestConn(key, conn, req, null);
    }
  }

  // First page may be embedded in the HTML (server-rendered) instead of fetched.
  function scanEmbedded() {
    for (const s of document.querySelectorAll('script[type="application/json"]')) {
      if (s.__igpSeen) continue;
      s.__igpSeen = true;
      const t = s.textContent;
      if (!t || !/page_info/.test(t) || !/"code"/.test(t)) continue;
      try { for (const { key, conn } of mediaConnections(JSON.parse(t))) ingestConn(key, conn, null, null); } catch { /* */ }
    }
  }

  const noteMediaUrl = (url, text) => {
    try {
      if (typeof text === 'string' && text.indexOf('play_count') >= 0) {
        NET.mediaUrls.add(new URL(url, location.href).pathname);
        if (NET.mediaUrls.size > 12) NET.mediaUrls.delete(NET.mediaUrls.values().next().value);
      }
    } catch { /* */ }
  };
  const isGQL = (u) => /\/(graphql\/query|api\/graphql)\/?(\?|$)/.test(String(u));
  const bodyToString = (b) => {
    if (typeof b === 'string') return b;
    try { if (b instanceof URLSearchParams) return b.toString(); } catch { /* */ }
    try { if (b instanceof FormData) return new URLSearchParams([...b].filter(([, v]) => typeof v === 'string')).toString(); } catch { /* */ }
    return null;
  };
  const origFetch = window.fetch;
  (() => {
    const XP = XMLHttpRequest.prototype;
    const xOpen = XP.open, xSend = XP.send, xSet = XP.setRequestHeader;
    XP.open = function (method, url) {
      try { this.__igp = { method: String(method).toUpperCase(), url: String(url), headers: {} }; } catch { /* */ }
      return xOpen.apply(this, arguments);
    };
    XP.setRequestHeader = function (k, v) {
      try { if (this.__igp) this.__igp.headers[k] = v; } catch { /* */ }
      return xSet.apply(this, arguments);
    };
    XP.send = function (body) {
      try {
        NET.seen.xhr++;
        const r = this.__igp;
        if (r && /instagram\.com|^\//.test(r.url)) {
          this.addEventListener('load', () => {
            try { if (this.responseType === '' || this.responseType === 'text') noteMediaUrl(r.url, this.responseText); } catch { /* */ }
          });
        }
        if (r && r.method === 'POST' && isGQL(r.url)) {
          r.body = bodyToString(body);
          if (r.body != null) {
            this.addEventListener('load', () => {
              try {
                const rt = this.responseType;
                if (rt === '' || rt === 'text') ingestPayload(parseChunks(this.responseText), r);
                else if (rt === 'json') ingestPayload([this.response], r);
              } catch { /* */ }
            });
          }
        }
      } catch { /* */ }
      return xSend.apply(this, arguments);
    };
    window.fetch = function (input, init) {
      const p = origFetch.apply(this, arguments);
      try {
        NET.seen.fetch++;
        const url = typeof input === 'string' ? input : input && input.url;
        const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const body = bodyToString(init && init.body);
        if (url && /^\/(api|graphql)\/|instagram\.com\/(api|graphql)\//.test(String(url)) && !(url && isGQL(url) && method === 'POST' && body != null)) {
          p.then((res) => res.clone().text()).then((t) => noteMediaUrl(url, t)).catch(() => {});
        }
        if (url && isGQL(url) && method === 'POST' && body != null) {
          const headers = {};
          new Headers((init && init.headers) || {}).forEach((v, k) => { headers[k] = v; });
          const r = { url: String(url), body, headers };
          p.then((res) => res.clone().text()).then((t) => { noteMediaUrl(url, t); ingestPayload(parseChunks(t), r); }).catch(() => {});
        }
      } catch { /* */ }
      return p;
    };
  })();

  const pickKey = (rec) => {
    const keys = Object.keys(rec.tpl);
    return keys.find((k) => /clips/i.test(k)) || keys[0] || null;
  };

  // Replay the captured query of `rec` for its next page.
  async function replayNext(rec, key) {
    const t = rec.tpl[key];
    const pg = rec.pg[key];
    const params = new URLSearchParams(t.body);
    const vars = JSON.parse(params.get('variables'));
    vars[cursorVar(vars)] = pg.cursor;
    if ('before' in vars) vars.before = null;
    params.set('variables', JSON.stringify(vars));
    const res = await origFetch.call(window, t.url, { method: 'POST', body: params.toString(), credentials: 'include', headers: t.headers });
    if (res.status === 429) { const e = new Error('Instagram rate-limited the reels query (429)'); e.rate = true; throw e; }
    if (!res.ok) throw new Error(`Instagram refused the reels query (HTTP ${res.status})`);
    const payloads = parseChunks(await res.text());
    for (const j of payloads) {
      const hit = mediaConnections(j && j.data ? j.data : j).find((c) => c.key === key);
      if (hit) { ingestConn(key, hit.conn, null, rec); return; }
    }
    const err = payloads.map((j) => j && j.errors && j.errors[0]).find(Boolean);
    const msg = err && (err.message || err.summary || err.description);
    if (/rate|limit|wait|try again/i.test(msg || '')) { const e = new Error('Instagram rate-limited the reels query'); e.rate = true; throw e; }
    throw new Error('Instagram reels query failed' + (msg ? ': ' + msg : ''));
  }

  const waitFor = async (cond, ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (cond()) return true; await sleep(200); }
    return !!cond();
  };

  // Get Instagram to issue a profile-grid query for this profile so we can learn it.
  async function ensureCaptured(st, ui) {
    const rec = st.rec;
    scanEmbedded();
    if (pickKey(rec)) return;
    const tab = [...document.querySelectorAll('a[href]')].find((a) => (a.getAttribute('href') || '').toLowerCase() === `/${st.user.toLowerCase()}/reels/`);
    if (tab && !/\/reels\/?$/.test(location.pathname)) {
      st.note = 'Opening the Reels tab…'; ui.refresh();
      tab.click();
      await waitFor(() => pickKey(rec), 8000);
      scanEmbedded();
    }
    // First page came with the HTML? Scroll so Instagram fetches the next one.
    for (let i = 0; i < 6 && !pickKey(rec) && !st.stop; i++) {
      st.note = 'Scrolling the Reels grid so Instagram loads more…'; ui.refresh();
      window.scrollTo(0, document.documentElement.scrollHeight);
      await waitFor(() => pickKey(rec), 1500);
    }
    window.scrollTo(0, 0);
    st.note = null;
  }

  function captureReport() {
    const s = NET.seen;
    const ctx = typeof window.wrappedJSObject !== 'undefined' ? 'content-script (cannot see page requests!)' : 'page';
    const fields = [...NET.fields].slice(-8).join(', ') || 'none';
    const urls = [...NET.mediaUrls].join(', ') || 'none';
    return `[context: ${ctx}; seen ${s.xhr} XHR, ${s.fetch} fetch, ${s.gql} GraphQL, ${s.media} media lists; GraphQL fields: ${fields}; responses with view counts: ${urls}]`;
  }

  function pickThumb(m) {
    const c = [...(m.image_versions2?.candidates || [])].sort((a, b) => a.width - b.width);
    return (c.find((x) => x.width >= 320) || c[c.length - 1] || {}).url || '';
  }
  const normReel = (m) => ({
    code: m.code,
    views: m.play_count ?? m.ig_play_count ?? m.view_count ?? m.video_view_count ?? null,
    likes: m.like_and_view_counts_disabled ? null : (m.like_count ?? null),
    comments: m.comment_count ?? null,
    taken: m.taken_at || 0,
    thumb: pickThumb(m),
    pinned: !!((m.clips_tab_pinned_user_ids && m.clips_tab_pinned_user_ids.length) ||
      (m.timeline_pinned_user_ids && m.timeline_pinned_user_ids.length)),
  });

  const sortStates = new Map(); // username -> UI state (kept so reopening continues where it left off)
  const getSortState = (user) => {
    if (!sortStates.has(user)) {
      sortStates.set(user, { user, rec: netUser(user), items: new Map(), loading: false, stop: false,
        error: null, note: null, tiles: new Map() });
    }
    return sortStates.get(user);
  };
  // pull everything captured for this profile (also what Instagram loads on its own) into the view
  function syncItems(st) {
    for (const [code, m] of st.rec.items) st.items.set(code, normReel(m));
    const key = pickKey(st.rec);
    const pg = key && st.rec.pg[key];
    st.done = !!(pg && pg.started && !pg.hasNext);
  }

  async function loadReels(st, ui) {
    if (st.loading) return;
    st.loading = true; st.stop = false; st.error = null;
    ui.refresh();
    const rec = st.rec;
    try {
      await ensureCaptured(st, ui);
      const key = pickKey(rec);
      if (!key) {
        console.warn('[Instagram Plus] capture report', captureReport(), NET);
        throw new Error("Couldn't catch Instagram's Reels query — open the Reels tab, scroll down a little, then press Continue " + captureReport());
      }
      let retries = 0;
      while (!st.stop && rec.pg[key].hasNext) {
        try {
          await replayNext(rec, key);
          retries = 0;
        } catch (e) {
          // Slowed down part-way: wait and retry the same page (30s, 60s, 120s).
          if (!e.rate || retries >= 3) throw e;
          const wait = 30 * 2 ** retries++;
          for (let s = wait; s > 0 && !st.stop; s--) {
            st.note = `Instagram is slowing us down — retrying in ${s}s`;
            ui.refresh();
            await sleep(1000);
          }
          st.note = null;
          continue;
        }
        ui.refresh();
        await sleep(700 + Math.random() * 700); // be gentle
      }
    } catch (e) {
      console.warn('[Instagram Plus] reels sort', e);
      st.error = (e.message || String(e)) + (e.rate ? ' — wait a few minutes, then Continue' : '');
    }
    st.note = null;
    st.loading = false;
    ui.refresh();
  }

  const SORTS = {
    views: { label: 'Most viewed', fn: (a, b) => (b.views ?? -1) - (a.views ?? -1) },
    likes: { label: 'Most liked', fn: (a, b) => (b.likes ?? -1) - (a.likes ?? -1) },
    comments: { label: 'Most commented', fn: (a, b) => (b.comments ?? -1) - (a.comments ?? -1) },
    newest: { label: 'Newest', fn: (a, b) => b.taken - a.taken },
    oldest: { label: 'Oldest', fn: (a, b) => a.taken - b.taken },
  };
  let sortKey = (() => { try { return localStorage.getItem('igplus-sort') || 'views'; } catch { return 'views'; } })();

  let sortOverlay = null;
  function closeSorter() {
    if (!sortOverlay) return;
    sortOverlay.__state.stop = true;
    sortOverlay.__unsub();
    sortOverlay.remove();
    sortOverlay = null;
    document.documentElement.style.overflow = '';
  }

  function makeTile(r) {
    const rank = h('span', { class: 'igp-tile-rank' });
    const tile = h('a', { class: 'igp-tile', href: `/reel/${r.code}/`, target: '_blank', rel: 'noopener' },
      h('img', { src: r.thumb, loading: 'lazy', alt: '', referrerPolicy: 'no-referrer' }),
      rank,
      r.pinned ? h('span', { class: 'igp-tile-pin', title: 'Pinned' }, '📌') : null,
      h('div', { class: 'igp-tile-info' },
        h('div', { class: 'igp-tile-views' }, '▶ ' + num(r.views)),
        h('div', { class: 'igp-tile-meta' },
          h('span', null, '♥ ' + num(r.likes)),
          h('span', null, '💬 ' + num(r.comments)),
          h('span', null, r.taken ? new Date(r.taken * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''))));
    tile.__rank = rank;
    return tile;
  }

  function openSorter(user) {
    closeSorter();
    const st = getSortState(user);

    const select = h('select', { onchange: () => { sortKey = select.value; try { localStorage.setItem('igplus-sort', sortKey); } catch { /* */ } ui.refresh(); } },
      Object.entries(SORTS).map(([k, s]) => h('option', { value: k }, s.label)));
    select.value = SORTS[sortKey] ? sortKey : 'views';
    const status = h('span', { class: 'igp-sort-status' });
    const action = h('button', { onclick: () => { if (st.loading) st.stop = true; else loadReels(st, ui); } });
    const grid = h('div', { class: 'igp-sort-grid' });
    const panel = h('div', { class: 'igp-sort-panel' },
      h('div', { class: 'igp-sort-head' },
        h('span', { class: 'igp-sort-title' }, `@${user} — reels`),
        status, select, action,
        h('button', { class: 'igp-sort-x', title: 'Close (Esc)', onclick: closeSorter }, '×')),
      grid);
    sortOverlay = h('div', { class: 'igp-sort-overlay', onclick: (e) => { if (e.target === sortOverlay) closeSorter(); } }, panel);
    sortOverlay.__state = st;
    for (const t of ['keydown', 'keyup', 'keypress', 'wheel']) sortOverlay.addEventListener(t, (e) => e.stopPropagation());
    sortOverlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSorter(); });

    let lastOrder = '';
    const ui = {
      refresh() {
        if (!sortOverlay || sortOverlay.__state !== st) return;
        syncItems(st);
        const n = st.items.size;
        status.classList.toggle('igp-err', !!st.error);
        status.textContent = st.error ? `${st.error} (${n} loaded)`
          : st.note ? `${st.note} (${n} loaded)`
          : st.loading ? `Loading… ${n} reels`
          : st.done ? `All ${n} reels loaded`
          : `${n} reels loaded`;
        action.textContent = st.loading ? 'Stop' : st.done ? 'Done' : n ? 'Continue' : 'Load';
        action.disabled = !st.loading && st.done;

        const list = [...st.items.values()].sort(SORTS[select.value].fn);
        const order = select.value + ':' + list.map((r) => r.code).join(',');
        if (order === lastOrder) return;
        lastOrder = order;
        if (!list.length) {
          grid.replaceChildren(h('div', { class: 'igp-sort-empty' }, st.loading ? 'Loading reels…' : st.error ? 'Nothing loaded.' : 'No reels found.'));
          return;
        }
        const frag = document.createDocumentFragment();
        list.forEach((r, i) => {
          let t = st.tiles.get(r.code);
          if (!t) { t = makeTile(r); st.tiles.set(r.code, t); }
          t.__rank.textContent = '#' + (i + 1);
          frag.appendChild(t);
        });
        grid.replaceChildren(frag);
      },
    };

    sortOverlay.__unsub = () => NET.subs.delete(ui.refresh);
    NET.subs.add(ui.refresh);
    document.body.appendChild(sortOverlay);
    document.documentElement.style.overflow = 'hidden';
    select.focus();
    ui.refresh();
    if (!st.done) loadReels(st, ui);
  }

  let sortFab = null;
  function updateSortButton() {
    const user = profileUser();
    if (sortOverlay && sortOverlay.__state.user !== user) closeSorter(); // navigated away (e.g. Back)
    if (!user) { if (sortFab) { sortFab.remove(); sortFab = null; } return; }
    if (!sortFab) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      for (const d of ['M7 4v16', 'M3 16l4 4 4-4', 'M17 20V4', 'M13 8l4-4 4 4']) {
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('stroke', 'currentColor');
        p.setAttribute('stroke-width', '2.2');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(p);
      }
      sortFab = h('button', { class: 'igp-sort-fab', title: 'Sort this profile\'s reels by views, likes, comments or date' }, svg, 'Sort reels');
      sortFab.addEventListener('click', () => openSorter(sortFab.__user));
    }
    if (!sortFab.isConnected && document.body) document.body.appendChild(sortFab);
    sortFab.__user = user;
  }

  /* ================================================================== *
   * Main loop — Instagram is a SPA that re-renders constantly, so rescan.
   * ================================================================== */

  function scan() {
    try { updateSeekbars(); } catch (e) { console.error('[Instagram Plus] seekbar', e); }
    try { updateButtons(); } catch (e) { console.error('[Instagram Plus] buttons', e); }
    try { updateSortButton(); } catch (e) { console.error('[Instagram Plus] sort button', e); }
  }

  let scanTimer = 0;
  const schedule = () => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = 0; scan(); }, 150);
  };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('scroll', () => { closeMenu(); schedule(); }, { capture: true, passive: true });
  addEventListener('resize', schedule, { passive: true });
  // carousel arrows / slide changes don't always add nodes
  document.addEventListener('click', () => setTimeout(schedule, 350), true);
  scan();
})();
