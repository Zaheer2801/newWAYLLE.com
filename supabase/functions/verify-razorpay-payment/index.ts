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
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(
      authHeader.replace('Bearer ', '')
    )
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }
    const userId = claimsData.claims.sub

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_id } = await req.json()

    // Verify signature
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')!
    const body = razorpay_order_id + '|' + razorpay_payment_id
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(keySecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
    const expectedSignature = Array.from(new Uint8Array(signature))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')

    if (expectedSignature !== razorpay_signature) {
      return new Response(JSON.stringify({ error: 'Payment verification failed' }), { status: 400, headers: corsHeaders })
    }

    const plan = PLANS[plan_id]
    if (!plan) {
      return new Response(JSON.stringify({ error: 'Invalid plan' }), { status: 400, headers: corsHeaders })
    }

    // Use service role to update subscription
    const adminSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Check if user has existing subscription
    const { data: existing } = await adminSupabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (existing) {
      await adminSupabase.from('subscriptions').update({
        plan: plan_id,
        resume_limit: (existing.resumes_used || 0) + plan.resume_limit,
        razorpay_payment_id,
        razorpay_order_id,
        amount_paid: plan.amount,
        currency: 'USD',
        status: 'active',
      }).eq('user_id', userId)
    } else {
      await adminSupabase.from('subscriptions').insert({
        user_id: userId,
        plan: plan_id,
        resume_limit: plan.resume_limit,
        resumes_used: 0,
        razorpay_payment_id,
        razorpay_order_id,
        amount_paid: plan.amount,
        currency: 'USD',
        status: 'active',
      })
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders })
  }
})
