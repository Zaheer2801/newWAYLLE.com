import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Fixed internal identity the access code unlocks. Never surfaced to the
// user — they only ever interact with the access code itself.
const ADMIN_EMAIL = 'admin@proudcv.com';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const identifier = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Checked before even comparing the submitted code, so a locked-out
    // caller can't keep probing at all.
    const { data: isLocked, error: lockCheckError } = await admin.rpc('is_admin_access_locked', { p_identifier: identifier });
    if (lockCheckError) throw lockCheckError;
    if (isLocked) {
      return new Response(JSON.stringify({ error: 'Too many failed attempts. Try again later.' }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { code } = await req.json();
    const ADMIN_ACCESS_CODE = Deno.env.get('ADMIN_ACCESS_CODE');
    if (!ADMIN_ACCESS_CODE) throw new Error('ADMIN_ACCESS_CODE is not configured');

    if (!code || typeof code !== 'string' || !timingSafeEqual(code, ADMIN_ACCESS_CODE)) {
      await admin.rpc('record_admin_access_failure', { p_identifier: identifier });
      return new Response(JSON.stringify({ error: 'Invalid access code' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await admin.rpc('clear_admin_access_failures', { p_identifier: identifier });

    // Find or create the fixed admin identity.
    let userId: string;
    const { data: list, error: listError } = await admin.auth.admin.listUsers();
    if (listError) throw listError;
    const existing = list.users.find((u) => u.email === ADMIN_EMAIL);

    if (existing) {
      userId = existing.id;
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: ADMIN_EMAIL,
        email_confirm: true,
      });
      if (createError || !created.user) throw createError ?? new Error('Failed to create admin identity');
      userId = created.user.id;
    }

    // Ensure the admin role is granted (idempotent).
    const { error: roleError } = await admin
      .from('user_roles')
      .upsert({ user_id: userId, role: 'admin' }, { onConflict: 'user_id,role' });
    if (roleError) throw roleError;

    // Issue a verifiable session token for this identity without sending
    // an actual email — we hand the hash straight back to the caller, who
    // exchanges it client-side via supabase.auth.verifyOtp.
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: ADMIN_EMAIL,
    });
    if (linkError || !linkData) throw linkError ?? new Error('Failed to generate session');

    return new Response(JSON.stringify({
      token_hash: linkData.properties.hashed_token,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error('admin-access error:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
