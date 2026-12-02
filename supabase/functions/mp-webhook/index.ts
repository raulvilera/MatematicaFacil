// Recebe as notificações do Mercado Pago e libera (ou retira) o acesso
// automaticamente. Publicar com verify_jwt = false.
import { createClient } from "npm:@supabase/supabase-js@2";

// Chaves do projeto: aceita o formato antigo (anon/service_role) e o novo (publishable/secret)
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
  if (!SECRET) return true; // sem segredo: seguimos, pois o pagamento é sempre reconsultado na API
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
    await db.rpc("complete_order", { p_order: orderId, p_payment_id: String(p.id) });

    // Registrar divisão de pagamento 50/50
    try {
      await db.rpc("register_payment_split", {
        p_order_id: orderId,
        p_payment_id: String(p.id),
        p_total_cents: paidCents,
      });
    } catch (e) {
      console.error("Erro ao registrar divisão de pagamento:", (e as Error).message);
      // Não falhar o pedido se a divisão não funcionar, apenas logar
    }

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
  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* notificações antigas vêm só pela URL */ }

  const type = body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(url.searchParams.get("data.id") ?? body.data?.id ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !dataId) return new Response("ignorado", { status: 200 });
  if (!(await validSignature(req, dataId))) return new Response("assinatura inválida", { status: 401 });
  if (!MP_TOKEN) return new Response("sem token", { status: 500 });

  const r = await fetch(`https://api.mercadopago.com/v1/payments/${dataId}`, {
    headers: { Authorization: `Bearer ${MP_TOKEN}` },
  });
  if (!r.ok) return new Response("pagamento não encontrado", { status: 200 });
  const result = await processPayment(await r.json());
  return new Response(result, { status: 200 });
});
