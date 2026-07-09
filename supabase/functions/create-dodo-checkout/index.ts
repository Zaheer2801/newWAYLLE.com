import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const DODO_API_URL = 'https://live.dodopayments.com'

const PLANS: Record<string, { amount: number; currency: string; resume_limit: number; label: string }> = {
  'plan_25': { amount: 499, currency: 'USD', resume_limit: 25, label: '25 Resumes Pack' },
  'plan_50': { amount: 899, currency: 'USD', resume_limit: 50, label: '50 Resumes Pack' },
  'plan_100': { amount: 1399, currency: 'USD', resume_limit: 100, label: '100 Resumes Pack' },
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

    const { plan_id, return_url } = await req.json()
    const plan = PLANS[plan_id]
    if (!plan) {
      return new Response(JSON.stringify({ error: 'Invalid plan' }), { status: 400, headers: corsHeaders })
    }

    const apiKey = Deno.env.get('DODO_PAYMENTS_API_KEY')!

    // Step 1: Create a product in DODO
    const productRes = await fetch(`${DODO_API_URL}/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        name: `ProudCV - ${plan.label}`,
        description: `${plan.resume_limit} AI-tailored resumes for ProudCV`,
        price: {
          currency: plan.currency,
          price: plan.amount,
          type: 'one_time_price',
          discount: 0,
          purchasing_power_parity: false,
        },
        tax_category: 'saas',
      }),
    })

    const product = await productRes.json()
    if (!productRes.ok) {
      console.error('DODO product creation failed:', JSON.stringify(product))
      return new Response(JSON.stringify({ error: 'Failed to create product' }), { status: 500, headers: corsHeaders })
    }

    // Step 2: Create checkout session
    const checkoutRes = await fetch(`${DODO_API_URL}/checkouts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        product_cart: [{ product_id: product.product_id, quantity: 1 }],
        return_url: return_url || 'https://proudcv.com',
        customer: {
          email: user.email,
          name: user.user_metadata?.full_name || user.email,
        },
        metadata: {
          user_id: user.id,
          plan_id: plan_id,
        },
      }),
    })

    const checkout = await checkoutRes.json()
    if (!checkoutRes.ok) {
      console.error('DODO checkout creation failed:', JSON.stringify(checkout))
      return new Response(JSON.stringify({ error: 'Failed to create checkout' }), { status: 500, headers: corsHeaders })
    }

    return new Response(JSON.stringify({
      checkout_url: checkout.checkout_url,
      session_id: checkout.session_id,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('Error:', err)
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders })
  }
})
