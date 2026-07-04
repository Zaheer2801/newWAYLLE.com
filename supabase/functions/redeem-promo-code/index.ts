import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders })
    }

    const { code } = await req.json()
    if (!code || typeof code !== 'string') {
      return new Response(JSON.stringify({ error: 'Missing code' }), { status: 400, headers: corsHeaders })
    }
    const normalizedCode = code.trim().toUpperCase()

    // Service role: this function is the only place promo codes get applied,
    // so it validates and writes with elevated privileges the client no longer has.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { data: promo, error: promoError } = await admin
      .from('promo_codes')
      .select('*')
      .eq('code', normalizedCode)
      .eq('is_active', true)
      .single()

    if (promoError || !promo) {
      return new Response(JSON.stringify({ error: 'Invalid or expired promo code' }), { status: 400, headers: corsHeaders })
    }
    if (promo.max_uses > 0 && promo.times_used >= promo.max_uses) {
      return new Response(JSON.stringify({ error: 'This promo code has reached its usage limit' }), { status: 400, headers: corsHeaders })
    }
    if (promo.expires_at && new Date(promo.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: 'This promo code has expired' }), { status: 400, headers: corsHeaders })
    }

    // Claim one use atomically: the WHERE clause only matches if times_used
    // hasn't moved since we read it, so two concurrent redemptions can't
    // both slip past max_uses.
    const { data: claimed, error: claimError } = await admin
      .from('promo_codes')
      .update({ times_used: promo.times_used + 1 })
      .eq('id', promo.id)
      .eq('times_used', promo.times_used)
      .select()
      .maybeSingle()

    if (claimError || !claimed) {
      return new Response(JSON.stringify({ error: 'This promo code was just claimed, please try again' }), { status: 409, headers: corsHeaders })
    }

    const resumesToAdd = promo.extra_resumes > 0
      ? promo.extra_resumes
      : (promo.discount_percent >= 100 ? 50 : 0)

    const { data: sub } = await admin
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()

    if (sub) {
      await admin.from('subscriptions').update({
        resume_limit: sub.resume_limit + resumesToAdd,
        plan: sub.plan === 'free' ? 'promo' : sub.plan,
      }).eq('user_id', user.id)
    } else {
      await admin.from('subscriptions').insert({
        user_id: user.id,
        plan: 'promo',
        resume_limit: 10 + resumesToAdd,
        resumes_used: 0,
        status: 'active',
      })
    }

    return new Response(JSON.stringify({ success: true, resumes_added: resumesToAdd }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('redeem-promo-code error:', err)
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders })
  }
})
