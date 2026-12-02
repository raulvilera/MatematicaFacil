// Cria o pedido e o pagamento no Mercado Pago (PIX ou Checkout Pro).
// O preço é sempre calculado aqui, no servidor, a partir do banco.
import { createClient } from "npm:@supabase/supabase-js@2";

// Chaves do projeto: aceita o formato antigo (anon/service_role) e o novo (publishable/secret)
function envKey(legacy: string, modern: string) {
  const v = Deno.env.get(legacy);
  if (v) return v;
  const raw = Deno.env.get(modern) ?? "";
  try { const j = JSON.parse(raw); return (j.default ?? Object.values(j)[0]) as string; } catch { return raw; }
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = envKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
const SERVICE = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const MP_TOKEN = Deno.env.get("MP_ACCESS_TOKEN") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
const CLIENT_ID = Deno.env.get("MP_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("MP_CLIENT_SECRET") ?? "";

// Token da conta do sócio conectada por OAuth (renova sozinho perto de vencer)
// deno-lint-ignore no-explicit-any
async function sellerToken(db: any): Promise<{ token: string; userId: string } | null> {
  const { data: c } = await db.from("mp_connection").select("*").eq("id", 1).maybeSingle();
  if (!c) return null;
  const soon = c.expires_at && new Date(c.expires_at).getTime() - Date.now() < 7 * 864e5;
  if (soon && c.refresh_token && CLIENT_ID && CLIENT_SECRET) {
    const r = await fetch("https://api.mercadopago.com/oauth/token", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "refresh_token", refresh_token: c.refresh_token }),
    });
    const t = r.ok ? await r.json() : null;
    if (t?.access_token) {
      await db.from("mp_connection").update({
        access_token: t.access_token, refresh_token: t.refresh_token ?? c.refresh_token,
        expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : c.expires_at,
        updated_at: new Date().toISOString(),
      }).eq("id", 1);
      return { token: t.access_token, userId: c.mp_user_id };
    }
  }
  return { token: c.access_token, userId: c.mp_user_id };
}

// Data no formato exigido pelo Mercado Pago, no fuso de Brasília
function brDate(msFromNow: number) {
  const d = new Date(Date.now() + msFromNow - 3 * 3600_000);
  return d.toISOString().replace("Z", "-03:00");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Faça login para comprar" }, 401);

  const db = createClient(SUPABASE_URL, SERVICE);
  let body: { course_ids?: string[]; coupon?: string; method?: string; ref?: string };
  try { body = await req.json(); } catch { return json({ error: "Requisição inválida" }, 400); }

  const ids = [...new Set((body.course_ids ?? []).filter((x) => typeof x === "string"))].slice(0, 20);
  const method = body.method === "checkout" ? "checkout" : "pix";
  if (!ids.length) return json({ error: "Carrinho vazio" }, 400);

  const { data: courses, error: cErr } = await db.from("courses")
    .select("id,title,price_cents").in("id", ids).eq("published", true);
  if (cErr) return json({ error: cErr.message }, 500);
  if (!courses || courses.length !== ids.length) return json({ error: "Algum curso não está mais disponível" }, 400);

  // Remove cursos que o aluno já possui com acesso ativo
  const { data: owned } = await db.from("enrollments").select("course_id,expires_at")
    .eq("user_id", user.id).in("course_id", ids);
  const active = new Set((owned ?? []).filter((e) => !e.expires_at || new Date(e.expires_at) > new Date()).map((e) => e.course_id));
  const items = courses.filter((c) => !active.has(c.id));
  if (!items.length) return json({ error: "Você já tem acesso a estes cursos" }, 400);

  const subtotal = items.reduce((s, c) => s + c.price_cents, 0);

  // Cupom
  let discount = 0, couponCode: string | null = null;
  if (body.coupon && body.coupon.trim()) {
    const { data: cp } = await db.rpc("check_coupon", { p_code: body.coupon, p_subtotal: subtotal });
    if (!cp?.valid) return json({ error: cp?.message ?? "Cupom inválido" }, 400);
    discount = cp.discount_cents; couponCode = cp.code;
  }
  const total = Math.max(0, subtotal - discount);

  // Afiliado (não vale indicar a si mesmo)
  let affiliateId: string | null = null, commission = 0;
  if (body.ref) {
    const { data: aff } = await db.from("affiliates").select("id,user_id,commission_percent,active")
      .eq("code", String(body.ref).toLowerCase()).maybeSingle();
    if (aff && aff.active && aff.user_id !== user.id) {
      affiliateId = aff.id; commission = Math.round(total * aff.commission_percent / 100);
    }
  }

  const { data: order, error: oErr } = await db.from("orders").insert({
    user_id: user.id, email: user.email, status: "pending", method: total === 0 ? "free" : method,
    subtotal_cents: subtotal, discount_cents: discount, total_cents: total,
    coupon_code: couponCode, affiliate_id: affiliateId, commission_cents: commission,
  }).select().single();
  if (oErr) return json({ error: oErr.message }, 500);

  await db.from("order_items").insert(items.map((c) => ({
    order_id: order.id, course_id: c.id, title: c.title, price_cents: c.price_cents,
  })));

  // Pedido gratuito (cupom de 100%)
  if (total === 0) {
    await db.rpc("complete_order", { p_order: order.id, p_payment_id: "gratuito" });
    return json({ order_id: order.id, status: "paid" });
  }

  // Divisão automática: a venda é criada na conta do sócio e o Mercado Pago
  // separa a comissão da plataforma (conta dona da aplicação) na hora.
  const { data: cfg } = await db.from("settings")
    .select("split_enabled,split_platform_percent,mp_fee_pix_percent,mp_fee_card_percent").eq("id", 1).single();
  let payToken = MP_TOKEN, sellerId: string | null = null, appFee = 0;
  if (cfg?.split_enabled) {
    const seller = await sellerToken(db);
    if (!seller) {
      await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
      return json({ error: "Divisão de pagamentos ativada, mas a conta do sócio não está conectada" }, 503);
    }
    payToken = seller.token; sellerId = seller.userId;
    const feePct = Number(method === "pix" ? cfg.mp_fee_pix_percent : cfg.mp_fee_card_percent) / 100;
    const netAfterMp = total * (1 - feePct);
    appFee = Math.max(0, Math.min(total - 1, Math.round(netAfterMp * Number(cfg.split_platform_percent) / 100)));
    await db.from("orders").update({ seller_mp_user_id: sellerId, platform_fee_cents: appFee }).eq("id", order.id);
  }

  if (!payToken) {
    await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    return json({ error: "Pagamentos ainda não configurados (MP_ACCESS_TOKEN ausente)" }, 503);
  }

  const notification_url = `${SUPABASE_URL}/functions/v1/mp-webhook`;
  const description = items.length === 1 ? items[0].title : `${items.length} cursos — Matemática Fácil`;
  const { data: prof } = await db.from("profiles").select("full_name").eq("id", user.id).single();
  const firstName = (prof?.full_name ?? "").split(" ")[0] || undefined;

  try {
    if (method === "pix") {
      const r = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: { Authorization: `Bearer ${payToken}`, "Content-Type": "application/json", "X-Idempotency-Key": order.id },
        body: JSON.stringify({
          transaction_amount: total / 100,
          description,
          payment_method_id: "pix",
          payer: { email: user.email, first_name: firstName },
          external_reference: order.id,
          notification_url,
          date_of_expiration: brDate(30 * 60_000),
          ...(sellerId ? { application_fee: appFee / 100 } : {}),
        }),
      });
      const p = await r.json();
      if (!r.ok) throw new Error(p?.message ?? "Erro no Mercado Pago");
      const td = p.point_of_interaction?.transaction_data ?? {};
      await db.from("orders").update({
        mp_payment_id: String(p.id), pix_qr: td.qr_code, pix_qr_base64: td.qr_code_base64,
        pix_expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
      }).eq("id", order.id);
      return json({ order_id: order.id, status: "pending", method: "pix" });
    }

    const prefItems = discount > 0
      ? [{ id: order.id, title: description, quantity: 1, unit_price: total / 100, currency_id: "BRL" }]
      : items.map((c) => ({ id: c.id, title: c.title, quantity: 1, unit_price: c.price_cents / 100, currency_id: "BRL" }));
    const back = SITE_URL ? `${SITE_URL}/pedido/${order.id}` : undefined;
    const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${payToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: prefItems,
        payer: { email: user.email, name: firstName },
        external_reference: order.id,
        notification_url,
        statement_descriptor: "MATFACIL",
        ...(sellerId ? { marketplace_fee: appFee / 100 } : {}),
        ...(back ? { back_urls: { success: back, pending: back, failure: back }, auto_return: "approved" } : {}),
      }),
    });
    const p = await r.json();
    if (!r.ok) throw new Error(p?.message ?? "Erro no Mercado Pago");
    await db.from("orders").update({ mp_preference_id: p.id, checkout_url: p.init_point }).eq("id", order.id);
    return json({ order_id: order.id, status: "pending", method: "checkout", checkout_url: p.init_point });
  } catch (e) {
    await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    return json({ error: `Não foi possível gerar o pagamento: ${(e as Error).message}` }, 502);
  }
});
