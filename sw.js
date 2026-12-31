/* 딮기 시그널 서비스 워커 · 오프라인 캐시 + 웹 푸시 */
const CACHE = 'dk-signal-v187';
const IMG_CACHE = 'dk-push-img-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './desktop.css',
  './langmenu.css',
  './home.css',
  './game.css',
  './friends.css',
  './games/ticketing.html',
  './games/goods.html',
  './titles-data.js',
  './titles-rules.js',
  './titles.js',
  './weekly.js',
  './weekpop.js',
  './pushsync.js',
  './fanart.js',
  './v362/titles.css',
  './v362/weekly.css',
  './v362/fanart.css',
  './v367/board.css',
  './v367/multiview.css',
  './v367/i18n-board.js',
  './v362/i18n-extra.js',
  './v362/i18n-extra2.js',
  './v362/i18n-goods.js',
  './v362/i18n-titles.js',
  './v362/i18n-weekly2.js',
  './v362/i18n-weekly3.js',
  './v362/i18n-weekly-copy.js',
  './v362/titles-l10n.js',
  './assets/pins/pin-doran.webp',
  './assets/pins/pin-kanavi.webp',
  './assets/pins/pin-showmaker.webp',
  './assets/pins/pin-smash.webp',
  './assets/pins/pin-delight.webp',
  './assets/pins/pin-normal.webp',
  './assets/pins/pin-rare.webp',
  './assets/pins/pin-secret.webp',
  './assets/pins/wk/w01-ticket.webp',
  './assets/pins/wk/w07-rabbit.webp',
  './assets/pins/wk/w08-mood.webp',
  './assets/pins/wk/w09-watch.webp',
  './assets/pins/wk/w10-flame.webp',
  './assets/pins/wk/w11-goldticket.webp',
  './assets/pins/wk/w12-roster.webp',
  './assets/goods/mood.webp',
  './assets/goods/fan.webp',
  './assets/goods/rabbit.webp',
  './assets/goods/jacket.webp',
  './assets/goods/shirt.webp',
  './assets/goods/worlds.webp',
  './assets/friends/doran.webp',
  './assets/friends/kanavi.webp',
  './assets/friends/showmaker.webp',
  './assets/friends/smash.webp',
  './assets/friends/delight.webp',
  './assets/friends/car.webp',
  './assets/friends/fan.webp',
  './assets/game/ticketing-thumb.webp',
  './assets/arena/poro.svg',
  './assets/arena/minion.svg',
  './assets/arena/scuttle.svg',
  './assets/arena/krug.svg',
  './assets/arena/gromp.svg',
  './assets/arena/raptor.svg',
  './assets/arena/sentinel.svg',
  './assets/arena/wolf.svg',
  './i18n.js',
  './data.js',
  './career.js',
  './app.js',
  './manifest.webmanifest',
  './manifest.json',
  './logo/dpluskia.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/badge-96.png',
  './icons/favicon-32.png',
  './assets/showmaker-9th-support.jpg',
  './assets/bstage-final-doran.jpg',
  './assets/newyear-2027-hero.jpg',
  './assets/book/bk-doran.webp',
  './assets/book/bk-kanavi.webp',
  './assets/book/bk-showmaker.webp',
  './assets/book/bk-smash.webp',
  './assets/book/bk-delight.webp',
  './assets/book/bk-doran-cover.webp',
  './assets/book/bk-kanavi-cover.webp',
  './assets/book/bk-showmaker-cover.webp',
  './assets/book/bk-smash-cover.webp',
  './assets/book/bk-delight-cover.webp',
  './fonts/pretendard-subset.woff2',
  './fonts/notothai.css',
  './fonts/notosansthai.woff2'
];

self.addEventListener('install', (event) => {
  /* v3.67.42 — 새 버전을 처음 받는 순간(예: 배포 직후 알림을 눌러 앱을 열 때) 에셋 90개 가까이를
   * 한꺼번에 요청하면 느린 회선에서 첫 화면 로딩까지 밀려 진행률이 멈추고 하얀 화면이 될 수 있어,
   * 8개씩 나눠 받습니다. 하나가 실패해도 나머지는 캐시에 남기고 설치는 끝냅니다(실패한 것은 다음 방문에 다시). */
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => {
        const queue = ASSETS.slice();
        const CONCURRENCY = 8;
        const worker = () => {
          if (!queue.length) return Promise.resolve();
          const url = queue.shift();
          return cache.add(url).catch(() => {}).then(worker);
        };
        const workers = [];
        for (let i = 0; i < CONCURRENCY; i++) workers.push(worker());
        return Promise.all(workers);
      })
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  /* 서버 API 는 항상 실시간 값을 씁니다(캐시 금지) */
  if (url.pathname.indexOf('/api/') > -1) return;

  /* 관리자 앱은 지금 별도 저장소·별도 도메인(dk-signal-admin.vercel.app)의 독립 PWA 입니다.
   * 이 저장소에는 /admin 경로가 없으므로 여기서 가로챌 것도 없습니다. */

  if (req.mode === 'navigate') {
    /* v3.56.0 — 앱 셸(index.html)만 '앱 문서'로 캐시합니다.
     * 게임 탭의 미니게임(games/ticketing.html)은 iframe 문서라 mode 가 똑같이 'navigate' 인데,
     * 이것까지 index.html 자리에 저장하면 앱 첫 화면이 게임으로 덮입니다. 따로 다룹니다. */
    const isShell = url.pathname === '/' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/dk-radar/');
    if (!isShell) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req))
      );
      return;
    }
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  /* 앱 코드·데이터·스타일은 네트워크 우선: 새 버전이 바로 보이게. (실패하면 캐시) */
  const fresh = ['script', 'style', 'document', 'worker'].indexOf(req.destination) > -1;
  if (fresh) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

/* ---------- 웹 푸시 ---------- */
/* 서버가 보내는 payload: {title, body, tag, url, kind, player, lang}
 *  v3.39.0 — 문구·lang 을 서버가 구독자 언어로 만들어 보냅니다. 여기서는 payload.lang 을 그대로 쓰고,
 *  제목·본문이 비었을 때의 폴백 문구와 '일정 보기' 버튼 이름만 그 언어로 준비합니다.
 * iOS 16.4+ 홈 화면 앱도 같은 showNotification 경로를 씁니다 — 제목이 비었거나 그리기가 실패하면
 * 알림이 그냥 사라지고(반복되면 구독이 해지될 수 있어) 최소 옵션으로 한 번 더 시도합니다. */
const PUSH_LANG = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
const PUSH_TEXT = {
  ko: { title: '딮기 시그널', body: '새 소식이 있어요.', action: '일정 보기' },
  en: { title: 'DK SIGNAL', body: 'There is new news.', action: 'View schedule' },
  ja: { title: 'DK SIGNAL', body: '新しいお知らせがあります。', action: '日程を見る' },
  zh: { title: 'DK SIGNAL', body: '有新的消息。', action: '查看赛程' },
  tw: { title: 'DK SIGNAL', body: '有新的消息。', action: '查看賽程' },
  vi: { title: 'DK SIGNAL', body: 'Có tin mới.', action: 'Xem lịch' },
  es: { title: 'DK SIGNAL', body: 'Hay novedades.', action: 'Ver calendario' },
  pt: { title: 'DK SIGNAL', body: 'Há novidades.', action: 'Ver calendário' },
  th: { title: 'DK SIGNAL', body: 'มีข่าวใหม่', action: 'ดูตารางแข่ง' },
  id: { title: 'DK SIGNAL', body: 'Ada kabar baru.', action: 'Lihat jadwal' }
};

/* v3.67.28 — 모바일 백그라운드에서 외부 챔피언 이미지(icon·image) 내려받기가 늦어지면
 *  showNotification 이 타임아웃으로 씹힐 수 있어, 폰 캐시(dk-push-img-v1)를 먼저 확인하고
 *  없으면 2.2초 안에 받은 이미지만 캐시에 저장해 씁니다(요금 0원). */
function swProbeImage(url, timeoutMs) {
  if (!url || typeof url !== 'string') return Promise.resolve(false);
  if (url.indexOf('./') === 0 || url.indexOf('/') === 0) return Promise.resolve(true);
  const checkCache = (typeof caches !== 'undefined')
    ? caches.open(IMG_CACHE).then((c) => c.match(url).then((hit) => ({ cache: c, hit: !!hit }))).catch(() => ({ cache: null, hit: false }))
    : Promise.resolve({ cache: null, hit: false });

  return checkCache.then(({ cache, hit }) => {
    if (hit) return true;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) { try { ctrl.abort(); } catch (e) {} } }, timeoutMs || 2200);
    return fetch(url, { mode: 'no-cors', signal: ctrl ? ctrl.signal : undefined })
      .then((res) => {
        clearTimeout(timer);
        if (cache && res) {
          try { cache.put(url, res.clone()).catch(() => {}); } catch (e) {}
        }
        return true;
      })
      .catch(() => { clearTimeout(timer); return false; });
  });
}

self.addEventListener('push', (event) => {
  let payload = {};
  try { if (event.data) payload = event.data.json() || {}; } catch (e) {}
  const lang = PUSH_LANG.indexOf(String(payload.lang || '').toLowerCase()) > -1 ? String(payload.lang).toLowerCase() : 'ko';
  const txt = PUSH_TEXT[lang] || PUSH_TEXT.ko;
  const title = String(payload.title || txt.title);
  const body = String(payload.body || txt.body);

  const rawIcon = payload.icon || '';
  const rawImage = payload.image || '';

  /* v3.24.0 지난 알림함: 앱을 열어 둔 기기에는 받은 알림을 바로 보내 🔔 배지·목록에 바로 반영합니다. */
  const tellClients = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    list.forEach((client) => {
      try {
        client.postMessage({
          type: 'dk-push',
          payload: {
            id: payload.tag || '', title: title, body: body, url: payload.url || '',
            kind: payload.kind || '', player: payload.player || '', mode: payload.mode || '',
            champ: payload.champ || '', pros: payload.pros || [], lang: lang
          }
        });
      } catch (e) {}
    });
  }).catch(() => {});

  const showNotif = Promise.all([
    swProbeImage(rawIcon, 2200),
    swProbeImage(rawImage, 2200)
  ]).then(([iconOk, imageOk]) => {
    const options = {
      body: body,
      icon: (iconOk && rawIcon) ? rawIcon : './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: payload.tag || 'dk-signal',
      renotify: true,
      lang: lang,
      silent: false,
      vibrate: [200, 100, 200],
      data: { url: payload.url || './', kind: payload.kind || '' }
    };
    if (imageOk && rawImage) options.image = rawImage;
    if (payload.kind === 'official') {
      options.actions = [{ action: 'open', title: txt.action }];
    }
    return self.registration.showNotification(title, options).catch(() =>
      self.registration.showNotification(title, {
        body: body,
        tag: options.tag,
        data: options.data
      }).catch(() => {})
    );
  });

  event.waitUntil(Promise.all([tellClients, showNotif]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.url || './';

  /* 라이브 방송 알림처럼 외부 URL(SOOP·CHZZK)은 새 창으로 엽니다. */
  let external = false;
  try {
    const u = new URL(target, self.location.origin);
    external = u.origin !== self.location.origin;
  } catch (e) { external = false; }
  if (external && self.clients.openWindow) {
    event.waitUntil(self.clients.openWindow(target));
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.indexOf(self.registration.scope) === 0) {
          if ('navigate' in client && target) { try { client.navigate(target); } catch (e) {} }
          if ('focus' in client) return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});

/* =====================================================================
 * v3.61.0 — 백그라운드 푸시 구독 자동 복구 강화
 *
 * 안드로이드 Chrome/WebAPK 는 앱을 며칠 안 열면 푸시 구독을 만료시키거나 교체합니다.
 *  · pushsubscriptionchange 가 오면 ① 새 구독(이벤트가 주는 newSubscription 이 있으면 그대로,
 *    없으면 지금 구독, 그것도 없으면 VAPID 공개키로 새로 생성)
 *  ② 옛 endpoint(oldEndpoint)를 함께 보내 서버가 **그 기기의 알림 설정(prefs)·언어·UA 를
 *    새 구독으로 옮기게** 합니다. (서비스 워커는 localStorage 를 못 읽어 prefs 를 모릅니다 —
 *    옛 endpoint 를 안 보내면 서버가 기본값으로 새로 저장해 선수별 알림 설정이 초기화됩니다.)
 *  ③ 서버가 renew:true(410 Gone)로 답하면 새 구독도 버리고 한 번만 더 받아 재전송합니다.
 *  여기서 실패해도 앱을 열면 syncPush 가 새 구독으로 갈아끼웁니다(2차 안전망).
 * ===================================================================== */
const SW_CFG_URL = './api/config';

/* base64url → Uint8Array (applicationServerKey) */
function swKeyToBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const s = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/* 서버 /api/config 의 push.publicKey — SW 는 앱의 메모리 값을 못 보므로 직접 받아 옵니다. */
async function swVapidKey() {
  try {
    const res = await fetch(SW_CFG_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const cfg = await res.json();
    const key = cfg && cfg.push && cfg.push.publicKey;
    return typeof key === 'string' && key.length > 20 ? key : null;
  } catch (e) { return null; }
}

async function swCreateSubscription(oldSub) {
  const key = await swVapidKey();
  if (key) {
    try {
      return await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: swKeyToBytes(key)
      });
    } catch (e) { /* 아래 옛 키로 한 번 더 시도 */ }
  }
  const oldKey = oldSub && oldSub.options && oldSub.options.applicationServerKey;
  if (oldKey) {
    return self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: oldKey });
  }
  return self.registration.pushManager.subscribe({ userVisibleOnly: true });
}

/* 새 구독을 서버에 알립니다 — 옛 endpoint 를 함께 보내 설정을 옮깁니다. */
async function swPostSubscription(sub, oldEndpoint) {
  const body = {
    subscription: sub.toJSON(),
    ua: (self.navigator && self.navigator.userAgent) || '',
    /* 참고 표시(SW 갱신). 알림 설정·언어는 아래 oldEndpoint 로 옛 구독에서 물려받습니다. */
    renew: true
  };
  if (oldEndpoint && oldEndpoint !== sub.endpoint) body.oldEndpoint = oldEndpoint;
  const res = await fetch('./api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => null);
  return { ok: !!res.ok, renew: !!(data && data.renew === true) };
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    let old = event.oldSubscription || null;
    if (!old) {
      try { old = await self.registration.pushManager.getSubscription(); } catch (e) { old = null; }
    }
    const oldEndpoint = old ? old.endpoint : '';

    let sub = event.newSubscription || null;
    if (!sub) {
      try { sub = await swCreateSubscription(old); } catch (e) { sub = null; }
    }
    /* 구독을 못 만들면 앱을 열 때 syncPush 가 다시 시도합니다. */
    if (!sub) return;

    let out;
    try { out = await swPostSubscription(sub, oldEndpoint); }
    catch (e) { return; }

    if (out.renew) {
      /* 서버가 410(만료)로 봤다면 이 구독도 버리고 한 번만 새로 받아 재전송합니다. */
      try { await sub.unsubscribe(); } catch (e) {}
      let again = null;
      try { again = await swCreateSubscription(old); } catch (e) { again = null; }
      if (again) {
        try { await swPostSubscription(again, oldEndpoint); } catch (e) {}
      }
    }
  })());
});
