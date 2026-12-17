// Rest-over push. The phone freezes the app soon after you leave it, so its own timer can't notify.
// Instead the app sends its push subscription here when a rest starts; this function waits out the
// rest and sends the push, which wakes the service worker even with the app closed.
//
// Needs the VAPID_PRIVATE_KEY environment variable in Vercel (the public key is in src/push.ts).
import * as webpush from 'web-push'
import { waitUntil } from '@vercel/functions'

const PUBLIC_KEY = 'BK3JIhj0AtEiclAA7lPC7RSfMSzegJllntKufVBcKXdAZXNgncR3qn9Iq-ZK6U7YrLLx-0Ot6nteQwIX2qVJpes'
/** Vercel's free plan lets a function run 300 s; keep a margin. */
const MAX_DELAY_MS = 280_000

interface Body {
  sub?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  delay?: number
  id?: string
  title?: string
  body?: string
  url?: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const text = (v: unknown, max: number) => String(v ?? '').slice(0, max)

export async function POST(req: Request) {
  const key = process.env.VAPID_PRIVATE_KEY
  if (!key) return Response.json({ error: 'VAPID_PRIVATE_KEY is not set' }, { status: 503 })
  let b: Body
  try {
    b = (await req.json()) as Body
  } catch {
    return Response.json({ error: 'bad json' }, { status: 400 })
  }
  const sub = b.sub
  const endpoint = sub?.endpoint ?? ''
  if (!endpoint.startsWith('https://') || !sub?.keys?.p256dh || !sub.keys.auth)
    return Response.json({ error: 'bad subscription' }, { status: 400 })
  const delay = Math.min(MAX_DELAY_MS, Math.max(0, Number(b.delay) || 0))
  const payload = JSON.stringify({
    id: text(b.id, 64),
    title: text(b.title, 120),
    body: text(b.body, 200),
    url: text(b.url, 300),
  })
  webpush.setVapidDetails('https://gym-beta-two.vercel.app', PUBLIC_KEY, key)
  // answer right away; the wait and the push run on after the response
  waitUntil(
    sleep(delay)
      .then(() =>
        webpush.sendNotification(
          { endpoint, keys: { p256dh: sub.keys!.p256dh!, auth: sub.keys!.auth! } },
          payload,
          { TTL: 60, urgency: 'high' },
        ),
      )
      .catch((e) => console.error('push failed', e?.statusCode ?? e)),
  )
  return Response.json({ ok: true, delay })
}
