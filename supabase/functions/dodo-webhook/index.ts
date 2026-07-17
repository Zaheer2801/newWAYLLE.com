import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PLANS: Record<string, { resume_limit: number; amount: number }> = {
  'plan_25': { resume_limit: 25, amount: 499 },
  'plan_50': { resume_limit: 50, amount: 899 },
  'plan_100': { resume_limit: 100, amount: 1399 },
}

function base64Decode(b64: string): Uint8Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

function base64Encode(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let result = 0
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return result === 0
}

// Dodo signs webhooks per the Standard Webhooks spec: HMAC-SHA256 over
// `${webhook-id}.${webhook-timestamp}.${raw body}`, keyed by the dashboard
// webhook secret (format `whsec_<base64>`).
async function verifyWebhookSignature(rawBody: string, headers: Headers, secret: string): Promise<boolean> {
  const webhookId = headers.get('webhook-id')
  const webhookTimestamp = headers.get('webhook-timestamp')
  const webhookSignature = headers.get('webhook-signature')
  if (!webhookId || !webhookTimestamp || !webhookSignature) return false

  // Reject stale/future timestamps to prevent replay of a captured payload.
  const ts = parseInt(webhookTimestamp, 10)
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false

  const secretBytes = base64Decode(secret.startsWith('whsec_') ? secret.slice(6) : secret)
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`

  const key = await crypto.subtle.importKey(
    'raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  )
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedContent))
  const expected = base64Encode(new Uint8Array(sigBuffer))

  // Header can carry multiple space-delimited "v1,<base64sig>" candidates.
  const candidates = webhookSignature.split(' ').map((s) => s.split(',')[1]).filter(Boolean)
  return candidates.some((sig) => timingSafeEqual(sig, expected))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const rawBody = await req.text()

    const secret = Deno.env.get('DODO_WEBHOOK_SECRET')
    if (!secret) {
      console.error('DODO_WEBHOOK_SECRET is not configured')
      return new Response(JSON.stringify({ error: 'Webhook not configured' }), { status: 500, headers: corsHeaders })
    }
    if (!(await verifyWebhookSignature(rawBody, req.headers, secret))) {
      console.error('Rejected webhook: invalid or missing signature')
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401, headers: corsHeaders })
    }

    const body = JSON.parse(rawBody)
    console.log('DODO webhook received:', JSON.stringify(body))

    const adminSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Idempotency: record this event id before acting on it. A unique-key
    // conflict means Dodo already delivered (and we already processed) this
    // exact event, so we no-op instead of granting credits a second time.
    const eventId = req.headers.get('webhook-id')!
    const { error: dedupeError } = await adminSupabase
      .from('processed_webhook_events')
      .insert({ event_id: eventId })
    if (dedupeError) {
      console.log('Duplicate webhook delivery, skipping:', eventId)
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // DODO sends webhook events for payment status changes
    const eventType = body.event || body.type

    // Handle payment succeeded
    if (eventType === 'payment.succeeded' || eventType === 'payment_succeeded' || eventType === 'checkout.completed') {
      const metadata = body.data?.metadata || body.metadata || {}
      const userId = metadata.user_id
      const planId = metadata.plan_id
      const paymentId = body.data?.payment_id || body.payment_id || body.data?.session_id || ''

      if (!userId || !planId) {
        console.error('Missing user_id or plan_id in webhook metadata')
        return new Response(JSON.stringify({ error: 'Missing metadata' }), { status: 400, headers: corsHeaders })
      }

      const plan = PLANS[planId]
      if (!plan) {
        console.error('Invalid plan_id:', planId)
        return new Response(JSON.stringify({ error: 'Invalid plan' }), { status: 400, headers: corsHeaders })
      }

      // Check existing subscription
      const { data: existing } = await adminSupabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .single()

      const previousLimit = existing?.resume_limit || 0
      const newLimit = previousLimit + plan.resume_limit

      if (existing) {
        await adminSupabase.from('subscriptions').update({
          plan: planId,
          resume_limit: newLimit,
          amount_paid: plan.amount,
          currency: 'USD',
          status: 'active',
          razorpay_payment_id: paymentId, // reusing column for dodo payment id
        }).eq('user_id', userId)
      } else {
        await adminSupabase.from('subscriptions').insert({
          user_id: userId,
          plan: planId,
          resume_limit: newLimit,
          resumes_used: 0,
          amount_paid: plan.amount,
          currency: 'USD',
          status: 'active',
          razorpay_payment_id: paymentId,
        })
      }

      await adminSupabase.from('subscription_credit_log').insert({
        user_id: userId,
        source: 'dodo_webhook',
        event_id: eventId,
        plan_id: planId,
        previous_limit: previousLimit,
        new_limit: newLimit,
        amount_paid: plan.amount,
      })

      console.log(`Subscription updated for user ${userId}, plan ${planId}`)
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('Webhook error:', err)
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders })
  }
})
