// ==========================================================================
// SERVICE WORKER: eerst het netwerk, bij geen of traag internet de bewaarde kopie
// Voeg nieuwe bestanden toe aan APP_FILES.
// ==========================================================================

const CACHE = 'aqm-v9';
const APP_FILES = [
  'src/config.js',
  'src/core/supabase.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.4/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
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
  'src/client/restTimer.js',
  'src/client/wakeLock.js',
  'src/client/workoutTracker.js',
  'src/coach/coachAgenda.js',
  'src/coach/coachClients.js',
  'src/coach/coachExercises.js',
  'src/coach/coachMasterTemplates.js',
  'src/coach/coachNav.js',
  'src/coach/coachProgress.js',
  'src/coach/coachTemplates.js',
  'src/components/alert.js',
  'src/components/cards.js',
  'src/components/dragSort.js',
  'src/components/exercisePicker.js',
  'src/components/progressView.js',
  'src/components/templateBuilder.js',
  'src/core/auth.js',
  'src/core/progress.js',
  'src/core/state.js',
  'src/core/storage.js',
  'src/core/utils.js',
  'src/data/exercisesData.js'
];
const PAGE_TIMEOUT = 3000;

// Pagina's die door traag internet uit de kopie kwamen. Hun andere bestanden komen
// daar ook uit, zodat er nooit oude en nieuwe bestanden door elkaar lopen.
const cachedPages = new Set();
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

  const fromNetwork = fetch(request).then(response => {
    if (response.ok || response.type === 'opaque') {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  });

  event.respondWith(respond(event, fromNetwork));
  event.waitUntil(fromNetwork.catch(() => {}));
});

async function respond({ request, clientId, resultingClientId }, fromNetwork) {
  const isPage = request.mode === 'navigate';
  const cached = await caches.match(request, { ignoreSearch: isPage });

  if (!cached) return fromNetwork;
  if (cachedPages.has(clientId) && !isPage) return cached;

  const useCache = () => {
    if (isPage) cachedPages.add(resultingClientId);
    return cached;
  };
  const answers = [fromNetwork.catch(useCache)];
  if (isPage) answers.push(new Promise(resolve => setTimeout(resolve, PAGE_TIMEOUT)).then(() => null));

  return (await Promise.race(answers)) || useCache();
}
