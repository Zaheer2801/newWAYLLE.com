import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getAesKey(): Promise<CryptoKey> {
  const secret = Deno.env.get('GMAIL_TOKEN_ENCRYPTION_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const rawHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', rawHash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptText(plain: string): Promise<string> {
  const key = await getAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  return `${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

async function decryptText(payload: string): Promise<string> {
  const [ivB64, dataB64] = payload.split('.');
  if (!ivB64 || !dataB64) throw new Error('Invalid encrypted token format');
  const key = await getAesKey();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(ivB64) },
    key,
    fromBase64(dataB64)
  );
  return new TextDecoder().decode(plain);
}

/**
 * Cloud Gmail OAuth & Direct Send service:
 * - status: check if caller has a cloud-connected Gmail refresh token
 * - exchange_code: exchange OAuth code for refresh token and encrypt at rest
 * - disconnect: revoke/delete stored Gmail connection
 * - send_raw: mint short-lived access token server-side & send RFC 2822 raw email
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
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const body = await req.json();
    const action = String(body?.action || 'status');

    const clientId = Deno.env.get('GOOGLE_CLIENT_ID') || '';
    const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';

    if (action === 'status') {
      const { data: conn } = await admin
        .from('gmail_connections')
        .select('gmail_email, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      return new Response(
        JSON.stringify({
          connected: Boolean(conn),
          email: conn?.gmail_email || null,
          cloudConfigured: Boolean(clientId && clientSecret),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'disconnect') {
      await admin.from('gmail_connections').delete().eq('user_id', user.id);
      return new Response(JSON.stringify({ connected: false }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!clientId || !clientSecret) {
      return new Response(
        JSON.stringify({ error: 'Cloud Gmail OAuth requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Supabase Secrets.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'exchange_code') {
      const code = String(body?.code || '');
      const redirectUri = String(body?.redirectUri || '');
      if (!code || !redirectUri) {
        return new Response(JSON.stringify({ error: 'Missing OAuth authorization code or redirectUri' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.refresh_token) {
        return new Response(
          JSON.stringify({ error: tokenData.error_description || 'Google did not return a refresh token. Re-consent with offline access.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let gmailEmail = '';
      if (tokenData.access_token) {
        const infoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (infoRes.ok) {
          const info = await infoRes.json();
          gmailEmail = info.email || '';
        }
      }

      const encrypted = await encryptText(tokenData.refresh_token);
      await admin.from('gmail_connections').upsert(
        {
          user_id: user.id,
          gmail_email: gmailEmail,
          refresh_token_encrypted: encrypted,
          scopes: tokenData.scope || '',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      return new Response(JSON.stringify({ connected: true, email: gmailEmail || user.email }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'send_raw') {
      const rawMessage = String(body?.rawMessage || body?.raw || '');
      const threadId = typeof body?.threadId === 'string' && body.threadId ? body.threadId : undefined;
      if (!rawMessage) {
        return new Response(JSON.stringify({ error: 'Missing rawMessage payload' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: conn } = await admin
        .from('gmail_connections')
        .select('refresh_token_encrypted')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!conn?.refresh_token_encrypted) {
        return new Response(JSON.stringify({ error: 'Gmail is not connected in cloud storage.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const refreshToken = await decryptText(conn.refresh_token_encrypted);
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      const refreshed = await refreshRes.json();
      if (!refreshRes.ok || !refreshed.access_token) {
        return new Response(JSON.stringify({ error: 'Gmail refresh token expired. Please reconnect Gmail.' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${refreshed.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: rawMessage, ...(threadId ? { threadId } : {}) }),
      });
      const sendData = await sendRes.json();
      if (!sendRes.ok) {
        return new Response(JSON.stringify({ error: sendData?.error?.message || 'Gmail send failed' }), {
          status: sendRes.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ ok: true, id: sendData.id }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('gmail-cloud-sync error:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
