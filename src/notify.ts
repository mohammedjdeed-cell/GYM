// Rest-over notification. The phone freezes the app soon after you leave it, so the reliable path is
// a server push: when a rest starts, api/rest.ts is asked to push when it ends, and the service
// worker (public/sw-notify.js) shows the notification. If push isn't available, the app's own timer
// still tries to notify while it is allowed to run.

const PUBLIC_KEY = 'BK3JIhj0AtEiclAA7lPC7RSfMSzegJllntKufVBcKXdAZXNgncR3qn9Iq-ZK6U7YrLLx-0Ot6nteQwIX2qVJpes'
const TAG = 'rest-over'

const supported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator
export const notifyState = (): NotificationPermission | 'unsupported' => (supported() ? Notification.permission : 'unsupported')

/** Must run from a tap: asks Android once for permission to show notifications. */
export async function askNotify() {
  if (!supported() || Notification.permission !== 'default') return notifyState()
  try {
    return await Notification.requestPermission()
  } catch {
    return notifyState()
  }
}

const b64 = (s: string) => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function subscription() {
  const reg = await navigator.serviceWorker.ready
  return (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(PUBLIC_KEY) }))
}

const tellWorker = async (id: string | null) => {
  const reg = await navigator.serviceWorker.ready
  reg.active?.postMessage({ type: 'rest', id })
}

/** true while the server will push for the current rest – the page then doesn't notify itself */
let pushed = false

/** A rest started (or was changed): ask the server to push when it ends. */
export async function scheduleRestOver(endAt: number, title: string, body: string) {
  pushed = false
  if (notifyState() !== 'granted' || !('PushManager' in window)) return
  try {
    const id = crypto.randomUUID()
    const [sub] = await Promise.all([subscription(), tellWorker(id)])
    const res = await fetch('api/rest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ sub: sub.toJSON(), delay: endAt - Date.now(), id, title, body, url: location.href }),
    })
    pushed = res.ok
  } catch {
    pushed = false
  }
}

/** Rest skipped or finished: a push still on its way is ignored, and any notification removed. */
export async function cancelRestOver() {
  pushed = false
  if (!supported()) return
  try {
    await tellWorker(null)
    const reg = await navigator.serviceWorker.getRegistration()
    for (const n of (await reg?.getNotifications({ tag: TAG })) ?? []) n.close()
  } catch {
    /* ignore */
  }
}

/** Fallback when the server push isn't set up: notify from the page, if the phone lets it run. */
export async function showRestOver(title: string, body: string) {
  if (pushed || notifyState() !== 'granted') return
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.showNotification(title, {
      body,
      tag: TAG,
      // @ts-expect-error renotify and vibrate are supported on Android Chrome but missing from the DOM types
      renotify: true,
      vibrate: [300, 150, 300, 150, 500],
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      data: { url: location.href },
    })
  } catch {
    /* no service worker yet (first visit) – the in-app beep still runs */
  }
}

/** Back in the app: remove a rest notification that has done its job. */
export async function clearRestOver() {
  if (!supported()) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    for (const n of (await reg?.getNotifications({ tag: TAG })) ?? []) n.close()
  } catch {
    /* ignore */
  }
}
