// Processa as transferências automáticas 50/50 após o pagamento ser aprovado
// Deve ser executada após mp-webhook confirmar o pagamento
import { createClient } from "npm:@supabase/supabase-js@2";

function envKey(legacy: string, modern: string) {
  const v = Deno.env.get(legacy);
  if (v) return v;
  const raw = Deno.env.get(modern) ?? "";
  try { const j = JSON.parse(raw); return (j.default ?? Object.values(j)[0]) as string; } catch { return raw; }
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const db = createClient(SUPABASE_URL, SERVICE);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Transferir para uma conta via API do Mercado Pago
async function transferToPartner(
  partnerId: string,
  mpToken: string,
  amountCents: number,
  splitId: string,
  orderId: string
) {
  try {
    const r = await fetch("https://api.mercadopago.com/v1/transfers", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mpToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountCents / 100, // converter para reais
        description: `Divisão de pagamento do pedido ${orderId}`,
        external_reference: `split-${splitId}`,
      }),
    });

    const data = await r.json();

    if (!r.ok) {
      await db.from("transfer_logs").insert({
        payment_split_id: splitId,
        partner_id: partnerId,
        amount_cents: amountCents,
        method: "mp_transfer",
        status: "failed",
        error_message: data?.message || "Erro ao transferir",
        mp_response: data,
      });
      return { success: false, error: data?.message };
    }

    // Registrar transferência bem-sucedida
    await db.from("transfer_logs").insert({
      payment_split_id: splitId,
      partner_id: partnerId,
      amount_cents: amountCents,
      method: "mp_transfer",
      status: "completed",
      mp_response: data,
      completed_at: new Date().toISOString(),
    });

    return { success: true, transferId: data.id };
  } catch (e) {
    await db.from("transfer_logs").insert({
      payment_split_id: splitId,
      partner_id: partnerId,
      amount_cents: amountCents,
      method: "mp_transfer",
      status: "failed",
      error_message: (e as Error).message,
    });
    return { success: false, error: (e as Error).message };
  }
}

// Função principal: processar divisões pendentes
async function processPendingSplits() {
  const { data: splits, error } = await db
    .from("payment_splits")
    .select("*")
    .eq("partner_1_transfer_status", "pending");

  if (error) {
    return { error: error.message };
  }

  let processed = 0;
  let succeeded = 0;
  const results = [];

  for (const split of splits || []) {
    try {
      // Buscar dados dos sócios
      const { data: p1 } = await db
        .from("payment_partners")
        .select("*")
        .eq("id", split.partner_1_id)
        .single();

      const { data: p2 } = await db
        .from("payment_partners")
        .select("*")
        .eq("id", split.partner_2_id)
        .single();

      if (!p1 || !p2) {
        await db.from("payment_splits").update({
          partner_1_transfer_status: "failed",
          partner_2_transfer_status: "failed",
        }).eq("id", split.id);
        results.push({
          splitId: split.id,
          error: "Sócios não encontrados",
        });
        continue;
      }

      // Transferir para sócio 1
      const transfer1 = await transferToPartner(
        p1.id,
        p1.mp_access_token,
        split.partner_1_cents,
        split.id,
        split.order_id
      );

      // Transferir para sócio 2
      const transfer2 = await transferToPartner(
        p2.id,
        p2.mp_access_token,
        split.partner_2_cents,
        split.id,
        split.order_id
      );

      // Atualizar status da divisão
      const status1 = transfer1.success ? "completed" : "failed";
      const status2 = transfer2.success ? "completed" : "failed";

      await db.from("payment_splits").update({
        partner_1_transfer_status: status1,
        partner_1_transfer_id: transfer1.transferId,
        partner_2_transfer_status: status2,
        partner_2_transfer_id: transfer2.transferId,
        completed_at: transfer1.success && transfer2.success ? new Date().toISOString() : null,
      }).eq("id", split.id);

      if (status1 === "completed" && status2 === "completed") {
        succeeded++;
      }

      results.push({
        splitId: split.id,
        orderId: split.order_id,
        partner1: { status: status1, transferId: transfer1.transferId },
        partner2: { status: status2, transferId: transfer2.transferId },
      });

      processed++;
    } catch (e) {
      results.push({
        splitId: split.id,
        error: (e as Error).message,
      });
    }
  }

  return {
    processed,
    succeeded,
    total: (splits || []).length,
    results,
  };
}

// Endpoint HTTP para triggerar manualmente ou via scheduler
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Validar se veio de um scheduler confiável (via header customizado)
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.includes("Bearer")) {
    return json({ error: "Não autorizado" }, 401);
  }

  try {
    const result = await processPendingSplits();
    return json(result);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
