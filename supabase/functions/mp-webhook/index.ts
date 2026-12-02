// Recebe as notificações do Mercado Pago e libera (ou retira) o acesso
// automaticamente. Publicar com verify_jwt = false.
// O pagamento é SEMPRE reconsultado na API do Mercado Pago com o nosso token,
// então uma notificação falsa não consegue liberar nada.
import { createClient } from "npm:@supabase/supabase-js@2";

function envKey(legacy: string, modern: string) {
  const v = Deno.env.get(legacy);
  if (v) return v;
  const raw = Deno.env.get(modern) ?? "";
  try { const j = JSON.parse(raw); return (j.default ?? Object.values(j)[0]) as string; } catch { return raw; }
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const MP_TOKEN = Deno.env.get("MP_ACCESS_TOKEN") ?? "";
const SECRET = Deno.env.get("MP_WEBHOOK_SECRET") ?? "";
const db = createClient(SUPABASE_URL, SERVICE);

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Validação oficial: manifest "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
async function validSignature(req: Request, dataId: string) {
  if (!SECRET) return true;
  const xs = req.headers.get("x-signature") ?? "";
  const rid = req.headers.get("x-request-id") ?? "";
  const parts = Object.fromEntries(xs.split(",").map((p) => p.trim().split("=", 2)));
  if (!parts.ts || !parts.v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  let manifest = "";
  if (id) manifest += `id:${id};`;
  if (rid) manifest += `request-id:${rid};`;
  manifest += `ts:${parts.ts};`;
  return (await hmacHex(SECRET, manifest)) === parts.v1;
}

// Tokens possíveis: conta do sócio (vendas divididas) e conta da plataforma
async function tokens() {
  const list: string[] = [];
  const { data: c } = await db.from("mp_connection").select("access_token").eq("id", 1).maybeSingle();
  if (c?.access_token) list.push(c.access_token);
  if (MP_TOKEN) list.push(MP_TOKEN);
  return list;
}

// deno-lint-ignore no-explicit-any
export async function processPayment(p: Record<string, any>) {
  const orderId = p.external_reference;
  if (!orderId) return "sem external_reference";
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order) return "pedido não encontrado";

  await db.from("payment_events").upsert(
    { id: `${p.id}:${p.status}`, order_id: orderId, status: p.status, payload: p },
    { onConflict: "id", ignoreDuplicates: true },
  );

  const paidCents = Math.round(Number(p.transaction_amount ?? 0) * 100);
  if (p.status === "approved") {
    if (paidCents + 1 < order.total_cents) return "valor divergente";
    // deno-lint-ignore no-explicit-any
    const fees: any[] = p.fee_details ?? [];
    const sum = (t: string) => Math.round(fees.filter((f) => f.type === t).reduce((s, f) => s + Number(f.amount ?? 0), 0) * 100);
    const net = Math.round(Number(p.transaction_details?.net_received_amount ?? 0) * 100);
    await db.from("orders").update({
      mp_fee_cents: sum("mercadopago_fee"),
      ...(order.seller_mp_user_id ? { platform_fee_cents: sum("application_fee"), seller_net_cents: net } : {}),
    }).eq("id", orderId);
    await db.rpc("complete_order", { p_order: orderId, p_payment_id: String(p.id) });
    return "aprovado";
  }
  if (["refunded", "charged_back"].includes(p.status)) {
    await db.rpc("revoke_order", { p_order: orderId, p_status: "refunded" });
    return "estornado";
  }
  if (["cancelled", "expired"].includes(p.status) && order.status === "pending" && order.method === "pix") {
    await db.from("orders").update({ status: "expired" }).eq("id", orderId);
    return "expirado";
  }
  return `status ${p.status}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const url = new URL(req.url);
  // deno-lint-ignore no-explicit-any
  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* notificações antigas vêm só pela URL */ }

  const type = body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(url.searchParams.get("data.id") ?? body.data?.id ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !dataId) return new Response("ignorado", { status: 200 });
  if (!(await validSignature(req, dataId))) {
    // Não confiamos no conteúdo da notificação: seguimos só reconsultando a API.
    console.warn("Assinatura do webhook não confere; reconsultando o pagamento na API");
  }

  for (const t of await tokens()) {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, { headers: { Authorization: `Bearer ${t}` } });
    if (r.ok) return new Response(await processPayment(await r.json()), { status: 200 });
  }
  return new Response("pagamento não encontrado", { status: 200 });
});
