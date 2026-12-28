// ==========================================================================
// SERVICE WORKER: eerst het netwerk, zonder verbinding de bewaarde kopie
// Voeg nieuwe bestanden toe aan APP_FILES.
// ==========================================================================

const CACHE = 'aqm-v5';
const APP_FILES = [
  'src/config.js',
  'src/core/supabase.js',
  'https://cdn.jsdelivr.net/npm/chart.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  './',
  'index.html',
  'privacy.html',
  'style.css',
  'manifest.webmanifest',
  'Images/icon.png',
  'Images/logo.png',
  'Images/app-icon-192.png',
  'src/app.js',
  'src/client/clientHistory.js',
  'src/client/clientNav.js',
  'src/client/clientProgress.js',
  'src/client/clientSessions.js',
  'src/client/clientTemplates.js',
  'src/client/workoutTracker.js',
  'src/coach/coachAgenda.js',
  'src/coach/coachClients.js',
  'src/coach/coachExercises.js',
  'src/coach/coachMasterTemplates.js',
  'src/coach/coachNav.js',
  'src/coach/coachProgress.js',
  'src/coach/coachTemplates.js',
  'src/components/alert.js',
  'src/core/auth.js',
  'src/core/state.js',
  'src/core/storage.js',
  'src/core/utils.js',
  'src/data/exercisesData.js'
];
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || (url.origin !== location.origin && !CDN_HOSTS.includes(url.hostname))) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok || response.type === 'opaque') {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
