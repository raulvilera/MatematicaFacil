// Consulta o Mercado Pago sob demanda (botão "Já paguei" e verificação
// periódica da página do pedido). Garante a liberação mesmo se um webhook falhar.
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
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = envKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
const SERVICE = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const MP_TOKEN = Deno.env.get("MP_ACCESS_TOKEN") ?? "";
const db = createClient(SUPABASE_URL, SERVICE);

// deno-lint-ignore no-explicit-any
async function apply(p: Record<string, any>, order: Record<string, any>) {
  await db.from("payment_events").upsert(
    { id: `${p.id}:${p.status}`, order_id: order.id, status: p.status, payload: p },
    { onConflict: "id", ignoreDuplicates: true },
  );
  const paidCents = Math.round(Number(p.transaction_amount ?? 0) * 100);
  if (p.status === "approved" && paidCents + 1 >= order.total_cents) {
    // deno-lint-ignore no-explicit-any
    const fees: any[] = p.fee_details ?? [];
    const sum = (t: string) => Math.round(fees.filter((f) => f.type === t).reduce((s, f) => s + Number(f.amount ?? 0), 0) * 100);
    const net = Math.round(Number(p.transaction_details?.net_received_amount ?? 0) * 100);
    await db.from("orders").update({
      mp_fee_cents: sum("mercadopago_fee"),
      ...(order.seller_mp_user_id ? { platform_fee_cents: sum("application_fee"), seller_net_cents: net } : {}),
    }).eq("id", order.id);
    await db.rpc("complete_order", { p_order: order.id, p_payment_id: String(p.id) });
    return true;
  }
  if (["refunded", "charged_back"].includes(p.status)) await db.rpc("revoke_order", { p_order: order.id, p_status: "refunded" });
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Faça login" }, 401);

  const { order_id } = await req.json().catch(() => ({}));
  const { data: order } = await db.from("orders").select("*").eq("id", order_id).maybeSingle();
  const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!order || (order.user_id !== user.id && prof?.role !== "admin")) return json({ error: "Pedido não encontrado" }, 404);
  if (order.status !== "pending") return json({ status: order.status });

  // Vendas divididas ficam na conta do sócio; as demais, na conta da plataforma
  let token = MP_TOKEN;
  if (order.seller_mp_user_id) {
    const { data: c } = await db.from("mp_connection").select("access_token").eq("id", 1).maybeSingle();
    if (c?.access_token) token = c.access_token;
  }
  if (!token) return json({ status: order.status });

  const h = { Authorization: `Bearer ${token}` };
  // deno-lint-ignore no-explicit-any
  let payments: Record<string, any>[] = [];
  if (order.mp_payment_id) {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${order.mp_payment_id}`, { headers: h });
    if (r.ok) payments = [await r.json()];
  } else {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${order.id}&sort=date_created&criteria=desc`, { headers: h });
    if (r.ok) payments = (await r.json()).results ?? [];
  }
  for (const p of payments) {
    if (await apply(p, order)) return json({ status: "paid" });
  }
  if (order.method === "pix" && order.pix_expires_at && new Date(order.pix_expires_at) < new Date()
      && !payments.some((p) => ["approved", "in_process"].includes(p.status))) {
    await db.from("orders").update({ status: "expired" }).eq("id", order.id);
    return json({ status: "expired" });
  }
  return json({ status: "pending" });
});
