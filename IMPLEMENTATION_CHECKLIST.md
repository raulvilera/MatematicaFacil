# ✅ Checklist de Implementação — Sistema de Split 50/50

Siga este checklist para implementar completamente o sistema de divisão automática.

---

## 📋 Fase 1: Preparação

- [ ] Ter dois tokens válidos do Mercado Pago (um para cada sócio)
- [ ] Testar os tokens: https://www.mercadopago.com/developers/panel/apps
- [ ] Ter acesso ao Supabase da sua plataforma
- [ ] Ter acesso ao repositório Git
- [ ] Revisar o arquivo `PAYMENT_SPLITS_SETUP.md`

---

## 🗄️ Fase 2: Banco de Dados

### Executar Migrações

1. [ ] Ir para **Supabase → SQL Editor**
2. [ ] Copiar conteúdo de `/supabase/migrations/004_payment_splits.sql`
3. [ ] Executar (ctrl+enter)
4. [ ] Verificar se criou as tabelas:
   - [ ] `payment_partners`
   - [ ] `payment_splits`
   - [ ] `transfer_logs`
5. [ ] Copiar conteúdo de `/supabase/migrations/005_payment_splits_functions.sql`
6. [ ] Executar todas as funções

### Testar Validação de Configuração

```sql
-- Deve retornar "Nenhum sócio configurado"
select * from public.validate_partners_config();
```

---

## 👥 Fase 3: Configurar os Sócios

### No Mercado Pago (Para cada sócio)

1. **Sócio 1:**
   - [ ] Login na conta do Mercado Pago do sócio 1
   - [ ] Ir para https://www.mercadopago.com/developers/panel/apps
   - [ ] Copiar **Access Token** (de Produção)
   - [ ] Guardar em local seguro

2. **Sócio 2:**
   - [ ] Logout e login com conta do sócio 2
   - [ ] Repetir o processo acima
   - [ ] Guardar o token

### No Supabase

1. [ ] Ir para **SQL Editor** do Supabase
2. [ ] Executar o script abaixo com os dados reais:

```sql
-- Sócio 1
insert into public.payment_partners (name, email, mp_access_token, pix_key, percentage, active)
values (
  'Nome do Sócio 1',
  'email1@example.com',
  'APP_USR_XXXXXXXX...',  -- Token do sócio 1
  'chave-pix-1',           -- CPF, email ou telefone
  50,
  true
);

-- Sócio 2
insert into public.payment_partners (name, email, mp_access_token, pix_key, percentage, active)
values (
  'Nome do Sócio 2',
  'email2@example.com',
  'APP_USR_YYYYYYYY...',  -- Token do sócio 2
  'chave-pix-2',           -- CPF, email ou telefone
  50,
  true
);
```

3. [ ] Testar a configuração:

```sql
select * from public.validate_partners_config();
-- Deve retornar: is_valid = true, message = "Configuração válida"
```

---

## 🔧 Fase 4: Atualizar Código

### Backend (Supabase Functions)

1. [ ] Colocar arquivo `/supabase/functions/mp-webhook/index.ts` (já foi modificado)
2. [ ] Colocar arquivo `/supabase/functions/mp-transfer-splits/index.ts`
3. [ ] Deploy das functions:

```bash
cd supabase
supabase functions deploy mp-webhook
supabase functions deploy mp-transfer-splits
```

4. [ ] Verificar se as functions foram publicadas no Supabase

### Frontend (Dashboard)

1. [ ] Colocar arquivo `/web/src/components/AdminSplitsDashboard.jsx`
2. [ ] Adicionar a rota/página no painel admin:

```jsx
import AdminSplitsDashboard from './components/AdminSplitsDashboard';

// Na rota de admin:
<Route path="/admin/splits" element={<AdminSplitsDashboard />} />
```

3. [ ] Proteger a rota para que apenas admins acessem

---

## 🧪 Fase 5: Testes

### Teste 1: Criar uma divisão manualmente

```sql
-- Buscar um pedido pago
select id, total_cents from public.orders where status = 'paid' limit 1;

-- Registrar uma divisão (substitua com ID real)
select * from public.register_payment_split(
  'uuid-do-pedido',
  'payment-id-teste',
  10000  -- R$ 100,00
);
```

Resultado esperado:
- [ ] Tabela `payment_splits` tem 1 linha nova
- [ ] Ambos os sócios têm R$ 50,00 cada
- [ ] Status de ambos = "pending"

### Teste 2: Processar transferências

```bash
curl -X POST https://seu-dominio.supabase.co/functions/v1/mp-transfer-splits \
  -H "Authorization: Bearer seu-token-publico" \
  -H "Content-Type: application/json"
```

Resultado esperado:
- [ ] Resposta com `"succeeded": 1` ou similar
- [ ] Tabela `transfer_logs` tem registros novos
- [ ] Status das transferências = "completed" ou "failed"

### Teste 3: Visualizar no Dashboard

1. [ ] Acessar `/admin/splits` no navegador
2. [ ] [ ] Ver os dois sócios listados
3. [ ] [ ] Ver estatísticas aparecerem
4. [ ] [ ] Ver a tabela com as divisões recentes

### Teste 4: Pagamento Real (Opcional, Fase Inicial)

1. [ ] Um cliente faz uma compra com PIX ou Checkout
2. [ ] Paga o valor
3. [ ] Webhook recebe notificação
4. [ ] Verifica em `payment_splits` se foi registrada a divisão
5. [ ] Aguarda processamento ou clica "Processar Transferências"
6. [ ] Verifica se ambos os sócios receberam os valores

---

## 🔐 Fase 6: Segurança e Produção

- [ ] **Nunca** colocar tokens do MP em arquivos `.env` ou commits
- [ ] Usar **Secrets** do Supabase para variáveis sensíveis
- [ ] Revisar políticas de Row Level Security (RLS) nas tabelas
- [ ] Testar acesso: apenas admins podem ver as divisões

### Configurar RLS (Row Level Security)

```sql
-- Habilitar RLS
alter table public.payment_splits enable row level security;
alter table public.payment_partners enable row level security;
alter table public.transfer_logs enable row level security;

-- Apenas admins podem ver
create policy "admin_view_splits" on public.payment_splits
  for select using (public.is_admin());

create policy "admin_view_partners" on public.payment_partners
  for select using (public.is_admin());

create policy "admin_view_logs" on public.transfer_logs
  for select using (public.is_admin());
```

---

## 📅 Fase 7: Automação (Opcional)

### Configurar Scheduler Automático

**Opção 1: Supabase Webhooks**

1. [ ] Ir para **Supabase → Database → Webhooks**
2. [ ] Criar webhook HTTP POST para:
   `https://seu-dominio.supabase.co/functions/v1/mp-transfer-splits`
3. [ ] Configurar intervalo: 5 minutos
4. [ ] Adicionar header: `Authorization: Bearer seu-secret-token`

**Opção 2: Vercel Cron (se usar Vercel)**

Adicionar em `vercel.json`:
```json
{
  "crons": [{
    "path": "/api/process-splits",
    "schedule": "*/5 * * * *"
  }]
}
```

---

## 📊 Fase 8: Monitoramento Contínuo

- [ ] Agendar verificação diária do dashboard
- [ ] Revisar tabela `transfer_logs` procurando por "failed"
- [ ] Se houver falhas, executar `retry_failed_splits()` manualmente
- [ ] Enviar relatório semanal aos sócios

### Query para Relatório Semanal

```sql
select * from public.get_split_stats(
  now() - interval '7 days',
  now()
);
```

---

## ✅ Checklist Final

Antes de considerar completo:

- [ ] Todos os testes passaram
- [ ] Dashboard carregando corretamente
- [ ] Dois sócios recebendo valores automaticamente
- [ ] Sem erros em `transfer_logs`
- [ ] RLS configurado
- [ ] Documentação revisada
- [ ] Scheduler funcionando (se configurado)
- [ ] Ambos os sócios confirmaram recebimento

---

## 🆘 Troubleshooting Rápido

| Problema | Solução |
|----------|---------|
| "Configuração de sócios incompleta" | Verifique: `select * from payment_partners where active = true;` |
| Transferências em "pending" | Verifique tokens do MP no Supabase Secrets |
| Dashboard não carrega | Verifique permissões de admin do usuário |
| Valor divergente | Certifique que pagamento no MP bate com order no BD |
| Transfer_logs com erro de autenticação | Tokens do MP podem ter expirado |

---

## 📞 Próximos Passos

1. Depois de tudo funcionando, considere:
   - [ ] Adicionar webhooks para notificar sócios
   - [ ] Dashboard de analytics mais detalhado
   - [ ] Suporte a mais de 2 sócios (percentuais customizáveis)
   - [ ] Exportar relatórios em PDF

---

**Pronto para começar? Siga a Fase 1 acima! 🚀**
