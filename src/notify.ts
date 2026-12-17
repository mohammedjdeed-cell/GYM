// Rest-over notification: shown by the service worker when the rest timer ends while the app is in
// the background or the screen is off (in the foreground the timer beeps and vibrates instead).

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

const TAG = 'rest-over'

export async function showRestOver(title: string, body: string) {
  if (notifyState() !== 'granted') return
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

/** Removes a rest notification that is no longer needed (rest skipped, or app opened). */
export async function clearRestOver() {
  if (!supported()) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    for (const n of (await reg?.getNotifications({ tag: TAG })) ?? []) n.close()
  } catch {
    /* ignore */
  }
}
