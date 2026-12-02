# 🏢 Arquitetura Multi-Produto com Split 50/50

Documentação da plataforma educacional com múltiplos produtos, cada um gerando receita compartilhada 50/50 entre os sócios.

---

## 📊 Visão Geral da Plataforma

```
┌─────────────────────────────────────────────────────────────┐
│          PLATAFORMA EDUCACIONAL MATEMÁTICA FÁCIL            │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   CURSOS     │  │ OCORRÊNCIAS  │  │ FORMULÁRIOS  │      │
│  │  (Vídeos)    │  │  (Gestão)    │  │(Integrações) │      │
│  │   R$ XX,XX   │  │   R$ XX,XX   │  │   R$ XX,XX   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                               │
│  ┌──────────────┐  ┌──────────────┐                         │
│  │  MODELO 3D   │  │ SIMULADORES  │                         │
│  │ (Anatomia)   │  │   (Prática)   │                         │
│  │   R$ XX,XX   │  │   R$ XX,XX   │                         │
│  └──────────────┘  └──────────────┘                         │
│                                                               │
│         ⬇️ TODAS AS VENDAS ⬇️                              │
│                                                               │
│         💳 MERCADO PAGO (Checkout/PIX)                     │
│                                                               │
│         📊 SISTEMA DE SPLIT 50/50                          │
│         ├─ Sócio 1: 50%                                    │
│         └─ Sócio 2: 50%                                    │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🛍️ Produtos Suportados

### 1. **Cursos Online** ✅ (Já implementado)
- Videoaulas estruturadas
- Acesso por tempo determinado
- Certificados
- Tabela: `courses` + `enrollments`

### 2. **Plataforma de Registro de Ocorrências** (Nova)
- Gestão de incidentes em sala/escola
- Tipos de ocorrências: disciplinar, médica, etc.
- Perfis: professor, diretor, responsáveis
- Tabela: `incidents`

### 3. **Formulários com Integrações** (Nova)
- Criação de formulários customizados
- Integrações: Google Forms, Typeform, Microsoft Forms
- Coleta de respostas
- Relatórios
- Tabela: `custom_forms`

### 4. **Modelo 3D do Corpo Humano** (Nova)
- Visualização interativa de anatomia
- Zoom, rotação, camadas
- Quiz interativo
- Tabela: `anatomy_models`

### 5. **Simuladores 3D** (Nova)
- Simulações de experimentos
- Realidade aumentada (AR)
- Histórico de tentativas
- Leaderboard
- Tabela: `simulations`

---

## 💰 Fluxo de Receita Unificado

### **Fluxo Geral** (funciona para qualquer produto)

```
1️⃣  Cliente Acessa Produto
    ↓
2️⃣  Clica em "Comprar" / "Assinar"
    ↓
3️⃣  Sistema Calcula Preço
    └─ Baseado no produto + cupom + afiliado
    ↓
4️⃣  Redireciona para MP (PIX/Checkout)
    ↓
5️⃣  Cliente Paga ✅
    ↓
6️⃣  Webhook Recebe Notificação
    ↓
7️⃣  Registra Divisão 50/50
    ├─ Sócio 1: 50%
    └─ Sócio 2: 50%
    ↓
8️⃣  Libera Acesso ao Produto
    ↓
9️⃣  Transferências Automáticas
    ├─ 50% → Conta MP Sócio 1
    └─ 50% → Conta MP Sócio 2
```

---

## 🗄️ Estrutura de Banco de Dados

### Tabela Genérica: `orders`
```sql
-- Funciona para TODOS os produtos
create table public.orders (
  id uuid primary key,
  user_id uuid,
  product_type text, -- 'course', 'incident_platform', 'forms', 'anatomy_3d', 'simulator'
  product_id uuid,   -- ID do produto específico
  quantity int,
  unit_price_cents int,
  total_cents int,
  status text,        -- pending, paid, expired, refunded
  method text,        -- pix, checkout
  mp_payment_id text,
  created_at timestamptz
);

-- Exemplo:
-- Course: (product_type='course', product_id=<id-do-curso>)
-- Formulário: (product_type='forms', product_id=<id-do-formulario>)
-- Simulador: (product_type='simulator', product_id=<id-do-simulador>)
```

### Tabelas de Acesso por Produto

```sql
-- CURSOS
create table public.enrollments (
  id uuid,
  user_id uuid,
  course_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz
);

-- PLATAFORMA DE OCORRÊNCIAS
create table public.incident_access (
  id uuid,
  user_id uuid,
  school_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz,
  permissions text[] -- ['view', 'create', 'edit', 'admin']
);

-- FORMULÁRIOS
create table public.form_access (
  id uuid,
  user_id uuid,
  form_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz
);

-- MODELO 3D
create table public.anatomy_access (
  id uuid,
  user_id uuid,
  model_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz
);

-- SIMULADORES
create table public.simulator_access (
  id uuid,
  user_id uuid,
  simulator_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz
);
```

---

## 🔄 Integração de Novo Produto

### Passo 1: Criar a Tabela do Produto

```sql
-- Exemplo: Nova plataforma de ocorrências
create table public.incident_platforms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price_cents int not null, -- R$ 50,00 = 5000
  category text, -- 'school', 'hospital', 'general'
  features jsonb, -- {modules: ['discipline', 'medical']}
  published boolean default false,
  created_at timestamptz default now()
);
```

### Passo 2: Criar a Rota de Checkout

```javascript
// /api/checkout (Node.js/Express)
app.post('/api/checkout', async (req, res) => {
  const { productType, productId, userId } = req.body;
  
  // Buscar produto
  let product, price;
  if (productType === 'course') {
    product = await db.from('courses').select('*').eq('id', productId).single();
  } else if (productType === 'incident_platform') {
    product = await db.from('incident_platforms').select('*').eq('id', productId).single();
  } else if (productType === 'forms') {
    product = await db.from('custom_forms').select('*').eq('id', productId).single();
  }
  // ... mais produtos
  
  // Criar pedido
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: productType,
    product_id: productId,
    unit_price_cents: product.price_cents,
    total_cents: product.price_cents,
    status: 'pending',
    method: req.body.method
  }).select().single();
  
  // Redirecionar para MP (mesmo código que usa hoje para cursos)
  // ... resto do código idêntico
});
```

### Passo 3: Webhook Libera Acesso

```javascript
// /functions/mp-webhook/index.ts (modificado)
async function completeOrder(orderId, paymentId) {
  const order = await db.from('orders').select('*').eq('id', orderId).single();
  
  // Registrar divisão 50/50 (automático!)
  await db.rpc('register_payment_split', {
    p_order_id: orderId,
    p_payment_id: paymentId,
    p_total_cents: order.total_cents
  });
  
  // Liberar acesso baseado no tipo de produto
  if (order.product_type === 'course') {
    await db.from('enrollments').insert({
      user_id: order.user_id,
      course_id: order.product_id,
      order_id: orderId
    });
  } 
  else if (order.product_type === 'incident_platform') {
    await db.from('incident_access').insert({
      user_id: order.user_id,
      school_id: order.product_id,
      order_id: orderId
    });
  }
  // ... etc para outros produtos
}
```

---

## 📈 Dashboard Unificado

O `AdminSplitsDashboard.jsx` já funciona para TODOS os produtos porque:

✅ Consulta `payment_splits` (agnóstico de produto)  
✅ Mostra estatísticas gerais  
✅ Não precisa de mudanças  

### Query para Ver Receita por Produto:

```sql
select 
  o.product_type,
  count(*) as vendas,
  sum(o.total_cents) / 100.0 as receita_total,
  sum(ps.partner_1_cents) / 100.0 as socio_1,
  sum(ps.partner_2_cents) / 100.0 as socio_2
from public.orders o
join public.payment_splits ps on ps.order_id = o.id
where o.status = 'paid'
group by o.product_type
order by receita_total desc;
```

---

## 🎯 Checklist de Implementação por Produto

### CURSOS ✅
- [x] Tabela `courses` existe
- [x] Tabela `enrollments` existe
- [x] Checkout implementado
- [x] Webhook integrado
- [x] Split 50/50 funcionando

### PLATAFORMA DE OCORRÊNCIAS
- [ ] Criar tabela `incident_platforms`
- [ ] Criar tabela `incident_access`
- [ ] Criar rota `/api/checkout?product=incident_platform`
- [ ] Integrar webhook (mesmo sistema)
- [ ] Split automático (sem mudanças!)

### FORMULÁRIOS COM INTEGRAÇÕES
- [ ] Criar tabela `custom_forms`
- [ ] Criar tabela `form_access`
- [ ] Criar rota `/api/checkout?product=forms`
- [ ] Integrar webhook (mesmo sistema)
- [ ] Split automático (sem mudanças!)

### MODELO 3D DO CORPO HUMANO
- [ ] Criar tabela `anatomy_3d_models`
- [ ] Criar tabela `anatomy_access`
- [ ] Criar rota `/api/checkout?product=anatomy_3d`
- [ ] Integrar webhook (mesmo sistema)
- [ ] Split automático (sem mudanças!)

### SIMULADORES 3D
- [ ] Criar tabela `simulations`
- [ ] Criar tabela `simulator_access`
- [ ] Criar rota `/api/checkout?product=simulator`
- [ ] Integrar webhook (mesmo sistema)
- [ ] Split automático (sem mudanças!)

---

## 💡 Vantagens da Arquitetura

| Aspecto | Benefício |
|---------|-----------|
| **Escalabilidade** | Adicionar novo produto = criar tabela + rota |
| **Consistência** | Mesmo sistema de split para TODOS |
| **Rastreabilidade** | Histórico completo em `payment_splits` |
| **Automatização** | Sem manual, 100% automático |
| **Flexibilidade** | Preços diferentes por produto |
| **Segurança** | RLS protege dados de cada sócio |

---

## 🔐 Segurança Multi-Produto

```sql
-- Sócio 1 pode ver apenas seus splits
select * from payment_splits 
where partner_1_id = auth.uid() 
   or partner_2_id = auth.uid();

-- Apenas admins veem todas as vendas
select * from orders 
where public.is_admin();
```

---

## 📊 Relatório de Receita Consolidado

### Query: Total de Receita Hoje

```sql
select 
  'Hoje' as periodo,
  count(distinct o.id) as total_vendas,
  sum(o.total_cents) / 100.0 as receita_total,
  sum(o.total_cents) / 100.0 / 2 as por_socio,
  jsonb_object_agg(o.product_type, count(*)) as vendas_por_produto
from public.orders o
where o.status = 'paid'
  and o.created_at::date = today();
```

### Resultado esperado:
```json
{
  "periodo": "Hoje",
  "total_vendas": 45,
  "receita_total": 1250.50,
  "por_socio": 625.25,
  "vendas_por_produto": {
    "course": 20,
    "simulator": 15,
    "forms": 10
  }
}
```

---

## 🚀 Próximas Fases

### **Fase 1: Cursos** (✅ Pronto)
- Sistema base implementado

### **Fase 2: Ocorrências** (3-4 semanas)
- Design da interface
- Implementação do backend
- Integração com split

### **Fase 3: Formulários** (3-4 semanas)
- Criador de formulários drag-drop
- Integrações (Google, Typeform)
- Relatórios

### **Fase 4: Modelos 3D** (6-8 semanas)
- Importar/criar modelos 3D (Blender)
- Integrar visualizador (Three.js)
- Quiz interativo

### **Fase 5: Simuladores 3D** (8-10 semanas)
- Desarrollo de simulações
- Physics engine
- AR support

---

## 📞 Suporte e Troubleshooting

**P: Como saber quanto cada sócio recebeu?**
```sql
select * from public.get_partner_stats('id-do-socio');
```

**P: Um produto parou de gerar receita?**
```sql
select * from orders where product_type = 'simulator' and status = 'paid';
```

**P: Preciso ajustar preço de um produto?**
- Edite `price_cents` na tabela do produto
- Próximas vendas usam o novo preço

**P: Como adicionar cupom específico por produto?**
- Estender tabela `coupons` com `product_type`
- Webhook calcula desconto antes do split

---

## ✨ Conclusão

Sua plataforma está pronta para crescer! 

✅ Um único sistema de split  
✅ Funciona para qualquer produto  
✅ Totalmente automático  
✅ Auditoria completa  

**Comece pela Fase 1 (Cursos) e escale gradualmente! 🚀**
