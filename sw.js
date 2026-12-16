// 쇼츠 퀴즈 생성기 - 오프라인용 서비스 워커
const C = 'shorts-quiz-v11';
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png',
  './emoji.webp', './emoji-LICENSE.txt'];
const CDN = ['https://cdn.tailwindcss.com'];

// 설치: 파일을 하나씩 저장 (하나가 실패해도 나머지는 저장)
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(C);
    await Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})));
    await Promise.all(CDN.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// 인터넷이 느리거나 끊겼을 때 오래 기다리지 않도록 제한 시간
const withTimeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, err => { clearTimeout(t); no(err); }); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // 앱 화면: 저장본을 먼저 보여주고, 인터넷이 되면 뒤에서 새 버전으로 교체 (다음 실행 때 반영)
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(C);
      const cached = (await c.match('./index.html')) || (await c.match('./'));
      const update = fetch(req).then(res => { if (res && res.ok) c.put('./index.html', res.clone()); return res; });
      if (cached) { e.waitUntil(update.catch(() => {})); return cached; }
      try { return await withTimeout(update, 8000); }
      catch (err) { return new Response('<meta charset="utf-8"><p style="font:18px sans-serif;padding:24px">처음 한 번은 인터넷이 연결된 상태에서 열어 주세요.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }
    })());
    return;
  }

  // 나머지 파일: 저장본 우선, 없으면 인터넷에서 받아 저장
  e.respondWith((async () => {
    const c = await caches.open(C);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) {
      e.waitUntil(fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) return c.put(req, res); }).catch(() => {}));
      return hit;
    }
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504 });
    }
  })());
});
