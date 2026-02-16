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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const body = await req.json()
    console.log('DODO webhook received:', JSON.stringify(body))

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

      const adminSupabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      )

      // Check existing subscription
      const { data: existing } = await adminSupabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .single()

      if (existing) {
        await adminSupabase.from('subscriptions').update({
          plan: planId,
          resume_limit: (existing.resumes_used || 0) + plan.resume_limit,
          amount_paid: plan.amount,
          currency: 'USD',
          status: 'active',
          razorpay_payment_id: paymentId, // reusing column for dodo payment id
        }).eq('user_id', userId)
      } else {
        await adminSupabase.from('subscriptions').insert({
          user_id: userId,
          plan: planId,
          resume_limit: plan.resume_limit,
          resumes_used: 0,
          amount_paid: plan.amount,
          currency: 'USD',
          status: 'active',
          razorpay_payment_id: paymentId,
        })
      }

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
