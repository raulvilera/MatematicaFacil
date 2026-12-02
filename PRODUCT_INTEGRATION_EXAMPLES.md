# 🔗 Exemplos de Integração - Multi-Produto

Código de exemplo para integrar cada produto ao sistema de checkout e split automático.

---

## 1️⃣ CURSOS (Já Implementado)

### Checkout

```javascript
// /api/checkout/course
async function checkoutCourse(req, res) {
  const { courseId, userId } = req.body;
  
  const course = await db.from('courses')
    .select('*')
    .eq('id', courseId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'course',
    product_id: courseId,
    unit_price_cents: course.price_cents,
    total_cents: course.price_cents,
    status: 'pending'
  }).select().single();
  
  // Redirecionar para MP...
}
```

---

## 2️⃣ PLATAFORMA DE OCORRÊNCIAS

### 1. Criar a Plataforma

```sql
insert into public.incident_platforms (name, slug, description, features, price_cents, category, published)
values (
  'Plataforma de Gestão de Ocorrências',
  'ocorrencias-basico',
  'Registre e acompanhe ocorrências em sala de aula',
  array['discipline', 'medical', 'incidents', 'parents_notification'],
  29900,  -- R$ 299,00
  'school',
  true
);
```

### 2. Rota de Checkout

```javascript
// /api/checkout/incident-platform
async function checkoutIncidentPlatform(req, res) {
  const { platformId, userId, schoolName } = req.body;
  
  const platform = await db.from('incident_platforms')
    .select('*')
    .eq('id', platformId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'incident_platform',
    product_id: platformId,
    unit_price_cents: platform.price_cents,
    total_cents: platform.price_cents,
    status: 'pending',
    metadata: { school_name: schoolName }
  }).select().single();
  
  // Webhook automaticamente:
  // 1. Aprova o pagamento
  // 2. Registra split 50/50
  // 3. Chama: grant_product_access(..., 'incident_platform', platformId)
}
```

### 3. Liberar Acesso (Automático no Webhook)

```javascript
// No mp-webhook/index.ts
await db.rpc('grant_product_access', {
  p_order_id: orderId,
  p_user_id: order.user_id,
  p_product_type: 'incident_platform',
  p_product_id: order.product_id,
  p_expires_at: null  // acesso vitalício ou calcular conforme plano
});
```

### 4. Usar a Plataforma

```jsx
// /pages/admin/incidents
export default function IncidentsPage() {
  const [incidents, setIncidents] = useState([]);
  
  useEffect(() => {
    // Verificar se usuário tem acesso
    const checkAccess = async () => {
      const { data: access } = await supabase
        .from('incident_access')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .single();
      
      if (!access) {
        return <div>Acesso não ativo. <a href="/buy/incident-platform">Comprar acesso</a></div>;
      }
      
      // Carregar ocorrências...
    };
  }, []);
  
  return (
    <div>
      <h1>Gestão de Ocorrências</h1>
      <IncidentsList incidents={incidents} />
    </div>
  );
}
```

---

## 3️⃣ FORMULÁRIOS COM INTEGRAÇÕES

### 1. Criar Formulário

```sql
insert into public.custom_forms (owner_id, title, description, price_cents, form_type, category, published)
values (
  'user-id-owner',
  'Formulário de Avaliação',
  'Avalie seus alunos com este formulário',
  4900,  -- R$ 49,00
  'with_integration',
  'assessment',
  true
);
```

### 2. Rota de Checkout

```javascript
// /api/checkout/form
async function checkoutForm(req, res) {
  const { formId, userId } = req.body;
  
  const form = await db.from('custom_forms')
    .select('*')
    .eq('id', formId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'forms',
    product_id: formId,
    unit_price_cents: form.price_cents,
    total_cents: form.price_cents,
    status: 'pending'
  }).select().single();
  
  // ... redirecionar para MP
}
```

### 3. Liberar Acesso

```javascript
// No webhook - libera acesso ao formulário
await db.rpc('grant_product_access', {
  p_order_id: orderId,
  p_user_id: order.user_id,
  p_product_type: 'forms',
  p_product_id: order.product_id,
  p_expires_at: new Date(Date.now() + 1 * 365 * 24 * 60 * 60 * 1000) // 1 ano
});
```

### 4. Integração com Google Forms

```javascript
// /lib/google-forms-integration.js
export async function integrateGoogleForm(formId, googleFormId, apiKey) {
  await db.from('custom_forms').update({
    integration_type: 'google_forms',
    integration_config: {
      form_id: googleFormId,
      api_key: apiKey,
      webhook_url: `${SITE_URL}/api/webhooks/google-forms`
    }
  }).eq('id', formId);
}

// Webhook para receber respostas do Google Forms
export async function handleGoogleFormsResponse(req, res) {
  const { form_id, response_data } = req.body;
  
  await db.from('form_responses').insert({
    form_id,
    respondent_email: response_data.email,
    responses: response_data.answers,
    submitted_at: new Date()
  });
}
```

---

## 4️⃣ MODELO 3D DO CORPO HUMANO

### 1. Adicionar Modelo

```sql
insert into public.anatomy_3d_models (title, slug, description, price_cents, system, model_url, language, with_quiz, published)
values (
  'Sistema Esquelético Completo',
  'sistema-esqueletico',
  'Explore interativamente todos os ossos do corpo humano',
  19900,  -- R$ 199,00
  'skeletal',
  '/models/anatomy/skeletal.glb',
  'pt-BR',
  true,
  true
);
```

### 2. Rota de Checkout

```javascript
// /api/checkout/anatomy-3d
async function checkoutAnatomy(req, res) {
  const { modelId, userId } = req.body;
  
  const model = await db.from('anatomy_3d_models')
    .select('*')
    .eq('id', modelId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'anatomy_3d',
    product_id: modelId,
    unit_price_cents: model.price_cents,
    total_cents: model.price_cents,
    status: 'pending'
  }).select().single();
  
  // ... redirecionar para MP
}
```

### 3. Liberar Acesso

```javascript
await db.rpc('grant_product_access', {
  p_order_id: orderId,
  p_user_id: order.user_id,
  p_product_type: 'anatomy_3d',
  p_product_id: order.product_id,
  p_expires_at: null  // acesso permanente
});
```

### 4. Viewer 3D (React + Three.js)

```jsx
// /components/Anatomy3DViewer.jsx
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { supabase } from '../lib/supabase';

export default function Anatomy3DViewer({ modelId, userId }) {
  const containerRef = useRef(null);
  
  useEffect(() => {
    // Verificar acesso
    const checkAccess = async () => {
      const { data: access } = await supabase
        .from('anatomy_access')
        .select('*')
        .eq('user_id', userId)
        .eq('model_id', modelId)
        .single();
      
      if (!access) {
        // Redirecionar para compra
        window.location.href = '/buy/anatomy-3d';
        return;
      }
      
      // Carregar modelo
      loadModel();
    };
    
    const loadModel = async () => {
      const { data: model } = await supabase
        .from('anatomy_3d_models')
        .select('*')
        .eq('id', modelId)
        .single();
      
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(window.innerWidth, window.innerHeight);
      containerRef.current.appendChild(renderer.domElement);
      
      const loader = new GLTFLoader();
      loader.load(model.model_url, (gltf) => {
        scene.add(gltf.scene);
        renderer.render(scene, camera);
      });
      
      // Controles de rotação, zoom, etc...
    };
    
    checkAccess();
  }, [modelId, userId]);
  
  return <div ref={containerRef} style={{ width: '100%', height: '100vh' }} />;
}
```

---

## 5️⃣ SIMULADORES 3D

### 1. Adicionar Simulador

```sql
insert into public.simulations (title, slug, description, subject, difficulty, price_cents, simulation_type, model_url, estimated_time_minutes, published)
values (
  'Simulador de Pêndulo',
  'simulador-pendulo',
  'Experimente com diferentes comprimentos e pesos',
  'physics',
  'beginner',
  9900,  -- R$ 99,00
  'experiment',
  '/models/simulations/pendulum.glb',
  15,
  true
);
```

### 2. Rota de Checkout

```javascript
// /api/checkout/simulator
async function checkoutSimulator(req, res) {
  const { simulatorId, userId } = req.body;
  
  const simulator = await db.from('simulations')
    .select('*')
    .eq('id', simulatorId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'simulator',
    product_id: simulatorId,
    unit_price_cents: simulator.price_cents,
    total_cents: simulator.price_cents,
    status: 'pending'
  }).select().single();
  
  // ... redirecionar para MP
}
```

### 3. Liberar Acesso

```javascript
await db.rpc('grant_product_access', {
  p_order_id: orderId,
  p_user_id: order.user_id,
  p_product_type: 'simulator',
  p_product_id: order.product_id,
  p_expires_at: null  // acesso permanente
});
```

### 4. Simulador (React + Babylon.js)

```jsx
// /components/SimulatorViewer.jsx
import { useEffect, useRef, useState } from 'react';
import * as BABYLON from 'babylonjs';
import { supabase } from '../lib/supabase';

export default function SimulatorViewer({ simulatorId, userId }) {
  const canvasRef = useRef(null);
  const [score, setScore] = useState(0);
  
  useEffect(() => {
    const checkAccessAndRun = async () => {
      const { data: access } = await supabase
        .from('simulator_access')
        .select('*')
        .eq('user_id', userId)
        .eq('simulator_id', simulatorId)
        .single();
      
      if (!access) {
        window.location.href = '/buy/simulator';
        return;
      }
      
      // Iniciar simulação
      const engine = new BABYLON.Engine(canvasRef.current, true);
      const scene = new BABYLON.Scene(engine);
      
      // Adicionar câmera e luz
      const camera = new BABYLON.UniversalCamera('camera1', new BABYLON.Vector3(0, 5, -10), scene);
      const light = new BABYLON.HemisphericLight('light1', new BABYLON.Vector3(0, 1, 0), scene);
      
      // Carregar modelo
      BABYLON.SceneLoader.ImportMesh('', '/models/simulations/', 'pendulum.gltf', scene, (meshes) => {
        // Adicionar controles e física
        
        engine.runRenderLoop(() => {
          scene.render();
        });
      });
      
      window.addEventListener('resize', () => {
        engine.resize();
      });
    };
    
    checkAccessAndRun();
  }, [simulatorId, userId]);
  
  return (
    <div>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100vh' }} />
      <div style={{ position: 'absolute', top: 20, right: 20, color: 'white' }}>
        <p>Pontuação: {score}</p>
      </div>
    </div>
  );
}
```

---

## 🔄 Fluxo Genérico para Novo Produto

### Passo 1: Criar Tabela no SQL

```sql
create table public.novo_produto (
  id uuid primary key,
  title text,
  price_cents integer,
  published boolean,
  created_at timestamptz
);
```

### Passo 2: Criar Tabela de Acesso

```sql
create table public.novo_produto_access (
  id uuid primary key,
  user_id uuid,
  produto_id uuid,
  order_id uuid,
  status text,
  expires_at timestamptz
);
```

### Passo 3: Criar Rota de Checkout

```javascript
app.post('/api/checkout/novo-produto', async (req, res) => {
  const { produtoId, userId } = req.body;
  
  const produto = await db.from('novo_produto')
    .select('*')
    .eq('id', produtoId)
    .single();
  
  const order = await db.from('orders').insert({
    user_id: userId,
    product_type: 'novo_produto',
    product_id: produtoId,
    unit_price_cents: produto.price_cents,
    total_cents: produto.price_cents,
    status: 'pending'
  }).select().single();
  
  // Redirecionar para MP...
});
```

### Passo 4: No Webhook, Apenas Adicione o Case

```javascript
// mp-webhook/index.ts
case 'novo_produto':
  await db.rpc('grant_product_access', {
    p_order_id: orderId,
    p_user_id: order.user_id,
    p_product_type: 'novo_produto',
    p_product_id: order.product_id
  });
  break;
```

---

## ✅ Checklist por Produto

### OCORRÊNCIAS
- [ ] Tabela `incident_platforms` criada
- [ ] Tabela `incident_access` criada
- [ ] Rota `/api/checkout/incident-platform` implementada
- [ ] RPC `grant_product_access` suporta 'incident_platform'
- [ ] Webhook integrado
- [ ] Split 50/50 funcionando
- [ ] Interface de acesso criada

### FORMULÁRIOS
- [ ] Tabela `custom_forms` criada
- [ ] Tabela `form_access` criada
- [ ] Rota `/api/checkout/form` implementada
- [ ] RPC `grant_product_access` suporta 'forms'
- [ ] Integração Google Forms (opcional)
- [ ] Split 50/50 funcionando

### MODELO 3D
- [ ] Tabela `anatomy_3d_models` criada
- [ ] Tabela `anatomy_access` criada
- [ ] Rota `/api/checkout/anatomy-3d` implementada
- [ ] Viewer 3D (Three.js) implementado
- [ ] RPC `grant_product_access` suporta 'anatomy_3d'
- [ ] Split 50/50 funcionando

### SIMULADORES
- [ ] Tabela `simulations` criada
- [ ] Tabela `simulator_access` criada
- [ ] Rota `/api/checkout/simulator` implementada
- [ ] Simulador com Babylon.js implementado
- [ ] RPC `grant_product_access` suporta 'simulator'
- [ ] Leaderboard implementado (opcional)
- [ ] Split 50/50 funcionando

---

## 🚀 Resumo

Cada novo produto segue o mesmo padrão:

1. ✅ Criar tabela do produto
2. ✅ Criar tabela de acesso
3. ✅ Criar rota de checkout
4. ✅ Adicionar case no webhook
5. ✅ Split automático 50/50 (sem código!)

**Nenhum código adicional para split - ele já funciona automaticamente!**
