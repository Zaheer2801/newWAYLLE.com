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

    // Per-user redemption lock: insert into the (user_id, promo_code_id)
    // ledger first. A unique-violation means this user already redeemed
    // this code, so reject before granting anything a second time.
    const { error: redemptionError } = await admin
      .from('promo_code_redemptions')
      .insert({ user_id: user.id, promo_code_id: promo.id })

    if (redemptionError) {
      if (redemptionError.code === '23505') {
        return new Response(JSON.stringify({ error: 'You have already redeemed this promo code' }), { status: 409, headers: corsHeaders })
      }
      throw redemptionError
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
      // Roll back the redemption lock so the user can retry the race.
      await admin.from('promo_code_redemptions').delete().eq('user_id', user.id).eq('promo_code_id', promo.id)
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

    const previousLimit = sub?.resume_limit || 0
    const newLimit = sub ? sub.resume_limit + resumesToAdd : 10 + resumesToAdd

    if (sub) {
      await admin.from('subscriptions').update({
        resume_limit: newLimit,
        plan: sub.plan === 'free' ? 'promo' : sub.plan,
      }).eq('user_id', user.id)
    } else {
      await admin.from('subscriptions').insert({
        user_id: user.id,
        plan: 'promo',
        resume_limit: newLimit,
        resumes_used: 0,
        status: 'active',
      })
    }

    await admin.from('subscription_credit_log').insert({
      user_id: user.id,
      source: 'promo_code',
      plan_id: normalizedCode,
      previous_limit: previousLimit,
      new_limit: newLimit,
      amount_paid: 0,
    })

    if (resumesToAdd > 0) {
      await admin.rpc('grant_waylle_credits', {
        p_user_id: user.id,
        p_credits: resumesToAdd * 16,
        p_label: `Promo code ${normalizedCode} (+${(resumesToAdd * 16).toLocaleString()} credits)`,
        p_action: 'topup',
      })
    }

    return new Response(JSON.stringify({ success: true, resumes_added: resumesToAdd, credits_added: resumesToAdd * 16 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('redeem-promo-code error:', err)
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders })
  }
})
