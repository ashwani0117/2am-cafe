/**
 * Service Worker for "2 A.M." 3D Study Cafe PWA
 * ---------------------------------------------
 * Caches static app shell files for fast launch while keeping /api/* and
 * /socket.io/* requests network-only for real-time multiplayer.
 */

const CACHE_NAME = '2am-cafe-3d-v23-classroom';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/cafe.css',
  '/classroom.css',
  '/classroom.js',
  '/cafe-menu.js',
  '/vendor/qrcode.js',
  '/study.css',
  '/study.js',
  '/spaces.js',
  '/cabin.css',
  '/cabin-scene.js',
  '/cabin.js',
  '/cabin-relay.js',
  '/cabin-audio.js',
  '/vendor/pixel-400.woff2',
  '/vendor/pixel-700.woff2',
  '/atmosphere.js',
  '/controls.js',
  '/config.js',
  '/avatar-builder.js',
  '/voxel-avatar.js',
  '/lofi-audio.js',
  '/vendor/three-r160.min.js',
  '/layout.js',
  '/navigation.js',
  '/cafe3d.js',
  '/main.js',
  '/manifest.webmanifest',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/gauri-sheet.png',
  '/assets/avatar2-sheet.png',
  '/assets/avatar3-sheet.png',
  '/assets/avatar4-sheet.png',
  '/assets/avatar5-sheet.png',
  '/assets/cafe-map.json',
  '/assets/decor-sheet.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k.startsWith('2am-cafe-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !SHELL_ASSETS.includes(url.pathname) ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/socket.io/')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
