// Conecta a conta do sócio pelo login do Mercado Pago (OAuth).
// Publicar com verify_jwt = false: o retorno do Mercado Pago chega sem login.
//   POST {action:"start"}      (admin) -> devolve o link de autorização
//   GET  ?code=...&state=...           -> troca o código pelos tokens e volta ao painel
//   POST {action:"disconnect"} (admin) -> remove a conexão
import { createClient } from "npm:@supabase/supabase-js@2";

function envKey(legacy: string, modern: string) {
  const v = Deno.env.get(legacy);
  if (v) return v;
  const raw = Deno.env.get(modern) ?? "";
  try { const j = JSON.parse(raw); return (j.default ?? Object.values(j)[0]) as string; } catch { return raw; }
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = envKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
const SERVICE = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const CLIENT_ID = Deno.env.get("MP_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("MP_CLIENT_SECRET") ?? "";
const USE_PKCE = (Deno.env.get("MP_OAUTH_PKCE") ?? "") === "true";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/mp-oauth`;
const db = createClient(SUPABASE_URL, SERVICE);

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = (n = 48) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function requireAdmin(req: Request) {
  const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", user.id).single();
  return p?.role === "admin" ? user : null;
}

function backToPanel(result: string) {
  const to = `${SITE_URL || ""}/admin/configuracoes?mp=${encodeURIComponent(result)}`;
  return new Response(null, { status: 302, headers: { Location: to } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  // Retorno do Mercado Pago depois que o sócio autoriza
  if (req.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return backToPanel("cancelado");

    const { data: st } = await db.from("mp_oauth_states").select("*").eq("state", state).maybeSingle();
    await db.from("mp_oauth_states").delete().eq("state", state);
    if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60_000) return backToPanel("expirado");

    const body: Record<string, string> = {
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "authorization_code",
      code, redirect_uri: REDIRECT_URI,
    };
    if (st.code_verifier) body.code_verifier = st.code_verifier;
    const r = await fetch("https://api.mercadopago.com/oauth/token", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const t = await r.json();
    if (!r.ok || !t.access_token) return backToPanel(`erro:${t?.message ?? t?.error ?? r.status}`);

    let email = null, nickname = null;
    const me = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${t.access_token}` } });
    if (me.ok) { const m = await me.json(); email = m.email ?? null; nickname = m.nickname ?? null; }

    await db.from("mp_connection").upsert({
      id: 1, mp_user_id: String(t.user_id), mp_email: email, mp_nickname: nickname,
      access_token: t.access_token, refresh_token: t.refresh_token ?? null, public_key: t.public_key ?? null,
      expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null,
      connected_by: st.user_id, connected_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    });
    return backToPanel("conectado");
  }

  // Ações do painel (somente administradores)
  const admin = await requireAdmin(req);
  if (!admin) return json({ error: "Acesso restrito a administradores" }, 403);
  const { action } = await req.json().catch(() => ({}));

  if (action === "start") {
    if (!CLIENT_ID || !CLIENT_SECRET) {
      return json({ error: "Faltam os segredos MP_CLIENT_ID e MP_CLIENT_SECRET da aplicação do Mercado Pago no Supabase." }, 400);
    }
    const state = randomString(24);
    let verifier: string | null = null, challenge = "";
    if (USE_PKCE) {
      verifier = randomString(48);
      challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    }
    await db.from("mp_oauth_states").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
    await db.from("mp_oauth_states").insert({ state, code_verifier: verifier, user_id: admin.id });
    const auth = new URL("https://auth.mercadopago.com/authorization");
    auth.searchParams.set("client_id", CLIENT_ID);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("platform_id", "mp");
    auth.searchParams.set("state", state);
    auth.searchParams.set("redirect_uri", REDIRECT_URI);
    if (USE_PKCE) { auth.searchParams.set("code_challenge", challenge); auth.searchParams.set("code_challenge_method", "S256"); }
    return json({ url: auth.toString(), redirect_uri: REDIRECT_URI });
  }

  if (action === "disconnect") {
    await db.from("mp_connection").delete().eq("id", 1);
    await db.from("settings").update({ split_enabled: false }).eq("id", 1);
    return json({ ok: true });
  }

  return json({ error: "Ação inválida" }, 400);
});
