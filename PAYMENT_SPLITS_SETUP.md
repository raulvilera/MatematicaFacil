# 💰 Sistema de Divisão de Pagamento 50/50

Guia completo para configurar a divisão automática de receita entre dois sócios no Mercado Pago.

---

## 🎯 Como Funciona

1. **Cliente faz uma compra** via PIX ou Checkout do MP
2. **Pagamento é aprovado** e o webhook é acionado
3. **Sistema registra a divisão** automaticamente (50% para cada sócio)
4. **Transferências são processadas** para as contas MP de cada sócio
5. **Ambos recebem os valores** em suas contas

---

## 📋 Setup Inicial

### 1. Adicionar os Dois Sócios (SQL)

Execute no Supabase SQL Editor:

```sql
-- Sócio 1
insert into public.payment_partners (name, email, mp_access_token, pix_key, percentage, active)
values (
  'Sócio 1',
  'socio1@email.com',
  'APP_USR_1234567890-xxxxxxxxxxxxxx',  -- Token do MP do sócio 1
  '12345678-1234-1234-1234-123456789012',  -- Chave PIX (opcional)
  50,
  true
);

-- Sócio 2
insert into public.payment_partners (name, email, mp_access_token, pix_key, percentage, active)
values (
  'Sócio 2',
  'socio2@email.com',
  'APP_USR_0987654321-xxxxxxxxxxxxxx',  -- Token do MP do sócio 2
  'socio2@email.com.br',  -- Chave PIX (email ou CPF)
  50,
  true
);
```

### 2. Obter os Tokens do Mercado Pago

**Para cada sócio:**

1. Ir para: https://www.mercadopago.com.ar/developers/panel
2. Fazer login com a conta de cada sócio
3. Ir em **Credentials** → **Acesso em Produção**
4. Copiar o **Access Token**

---

## 🚀 Fluxo Automático

### O que acontece quando um pagamento é aprovado:

1. **Webhook recebe notificação** do Mercado Pago
2. **Sistema chama** `register_payment_split()` com:
   - `order_id`: ID do pedido
   - `payment_id`: ID do pagamento no MP
   - `total_cents`: Valor total em centavos

3. **Função calcula:**
   - Sócio 1: 50% do total
   - Sócio 2: 50% do total

4. **Registra na tabela** `payment_splits`

5. **Função de transferência** processa os splits:
   - Transfere 50% para conta MP do sócio 1
   - Transfere 50% para conta MP do sócio 2
   - Registra tentativas em `transfer_logs`

---

## 📊 Monitoramento

### Ver todas as divisões de pagamento:

```sql
select 
  ps.id,
  o.id as order_id,
  ps.total_cents / 100.0 as total_reais,
  ps.partner_1_cents / 100.0 as partner_1_reais,
  ps.partner_2_cents / 100.0 as partner_2_reais,
  ps.partner_1_transfer_status,
  ps.partner_2_transfer_status,
  ps.created_at
from public.payment_splits ps
join public.orders o on ps.order_id = o.id
order by ps.created_at desc;
```

### Ver transferências que falharam:

```sql
select 
  tl.id,
  pp.name,
  tl.amount_cents / 100.0 as amount_reais,
  tl.error_message,
  tl.attempted_at
from public.transfer_logs tl
join public.payment_partners pp on tl.partner_id = pp.id
where tl.status = 'failed'
order by tl.attempted_at desc;
```

---

## 🔄 Processar Divisões Manualmente

Se precisar processar as transferências manualmente:

```bash
curl -X POST https://seu-dominio.supabase.co/functions/v1/mp-transfer-splits \
  -H "Authorization: Bearer seu-token" \
  -H "Content-Type: application/json"
```

Resposta exemplo:
```json
{
  "processed": 5,
  "succeeded": 5,
  "total": 5,
  "results": [
    {
      "splitId": "uuid...",
      "orderId": "uuid...",
      "partner1": {
        "status": "completed",
        "transferId": "12345"
      },
      "partner2": {
        "status": "completed",
        "transferId": "12346"
      }
    }
  ]
}
```

---

## 🛠️ Troubleshooting

### Problema: "Configuração de sócios incompleta"

**Solução:** Verifique se há exatamente 2 sócios ativos:

```sql
select * from public.payment_partners where active = true;
```

### Problema: Transferências ficando em "pending"

**Verificar:**
1. Os tokens do MP são válidos?
2. As contas têm saldo suficiente?
3. Há limite de transferências por hora?

**Ver logs:**
```sql
select * from public.transfer_logs where status = 'pending' or status = 'failed';
```

### Problema: Valor divergente

Certifique-se que o valor pago no MP bate com o valor registrado no pedido.

---

## 📱 API Endpoints

### Obter status de uma divisão:

```bash
GET /v1/payment-splits/{split-id}
```

### Listar todas as transferências de um sócio:

```bash
GET /v1/partners/{partner-id}/transfers
```

---

## ⚙️ Scheduler (Automático)

Para processar divisões automaticamente a cada 5 minutos:

1. Ir ao **Supabase → Database → Webhooks**
2. Criar um webhook HTTP POST para:
   `https://seu-dominio.supabase.co/functions/v1/mp-transfer-splits`
3. Configurar intervalo: **5 minutos**
4. Header: `Authorization: Bearer seu-token-secreto`

---

## 🔐 Segurança

- **Nunca** compartilhe os tokens do MP
- **Use** variáveis de ambiente para tokens
- **Rotarize** os tokens periodicamente
- **Monitore** transferências suspeitas em `transfer_logs`

---

## 📞 Suporte

Se encontrar erros, verifique:
1. Console de erros do Supabase
2. Logs em `payment_splits` e `transfer_logs`
3. Status do Mercado Pago
