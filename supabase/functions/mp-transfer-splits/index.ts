// Desativada: a divisão 50/50 agora é feita pelo Split oficial do Mercado Pago
// (application_fee / marketplace_fee) no momento do pagamento, em create-checkout.
// Esta função antiga tentava transferir depois, sem destino válido e com
// autenticação fraca, e por isso foi substituída.
Deno.serve(() =>
  new Response(JSON.stringify({ error: "Função desativada. A divisão é feita pelo Split do Mercado Pago." }), {
    status: 410, headers: { "Content-Type": "application/json" },
  })
);
