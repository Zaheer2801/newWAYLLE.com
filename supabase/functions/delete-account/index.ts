import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

/**
 * Self-service account & PII deletion endpoint.
 * Deletes caller's private resume files from Storage, purges support/contact inquiries,
 * and deletes the auth.users record (triggering ON DELETE CASCADE across customer tables).
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const uid = user.id;

    // 1. Delete all files inside private user-resumes/${uid}/ storage folder
    const { data: files } = await adminClient.storage.from('user-resumes').list(uid, { limit: 1000 });
    if (files && files.length > 0) {
      const paths = files.map((f) => `${uid}/${f.name}`);
      await adminClient.storage.from('user-resumes').remove(paths);
    }

    // 2. Purge support/contact rows that use nullable user_id
    await adminClient.from('service_requests').delete().eq('user_id', uid);
    await adminClient.from('contact_requests').delete().eq('user_id', uid);
    await adminClient.from('activity_logs').delete().eq('user_id', uid);

    // 3. Delete auth user (cascades profiles, user_wallets, tailored_resumes, applications, etc.)
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(uid);
    if (deleteErr) {
      console.error('Failed to delete auth user:', deleteErr);
      return new Response(JSON.stringify({ error: 'Could not complete account deletion.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('delete-account error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
