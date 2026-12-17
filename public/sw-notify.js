// Added to the generated service worker (vite.config.ts → workbox.importScripts).
// The current rest is kept in Cache Storage because the worker can be stopped between messages.
const REST_CACHE = 'gym-rest'
const REST_KEY = 'current-rest'

async function currentRest() {
  const c = await caches.open(REST_CACHE)
  const r = await c.match(REST_KEY)
  return r ? (await r.json()).id : null
}

self.addEventListener('message', (event) => {
  const d = event.data
  if (!d || d.type !== 'rest') return
  event.waitUntil(caches.open(REST_CACHE).then((c) => c.put(REST_KEY, new Response(JSON.stringify({ id: d.id || null })))))
})

// rest over: sent by api/rest.ts when the rest ends
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    /* not ours */
  }
  event.waitUntil(
    (async () => {
      const [id, list] = await Promise.all([currentRest(), self.clients.matchAll({ type: 'window', includeUncontrolled: true })])
      // still looking at the app: it beeps and vibrates by itself
      if (list.some((c) => c.visibilityState === 'visible')) return
      // skipped or replaced by a newer rest
      if (d.id && id !== d.id) return
      await self.registration.showNotification(d.title || 'Rest over', {
        body: d.body || '',
        tag: 'rest-over',
        renotify: true,
        vibrate: [300, 150, 300, 150, 500],
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        data: { url: d.url || self.registration.scope },
      })
    })(),
  )
})

// tapping the notification opens the app again
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus()
      return self.clients.openWindow(url)
    }),
  )
})
