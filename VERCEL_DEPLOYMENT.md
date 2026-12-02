# 🚀 Deploy na Vercel - Guia Completo

Sua plataforma MatematicaFacil está pronta para ser deployada na Vercel em poucos minutos!

---

## 📋 Pré-Requisitos

- ✅ Conta no Vercel (https://vercel.com)
- ✅ Repositório no GitHub (já conectado)
- ✅ Variáveis de ambiente do Supabase

---

## 🔧 Passo 1: Preparar as Variáveis de Ambiente

### No Supabase:
1. Ir para **Settings → API**
2. Copiar:
   - **Project URL** (ex: `https://seu-projeto.supabase.co`)
   - **Anon Public Key** (a chave pública)

### Guardar para usar no Passo 3:
```
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-publica
```

---

## 🌐 Passo 2: Conectar GitHub ao Vercel

1. Ir para https://vercel.com
2. Fazer login com sua conta
3. Clicar em **"Add New..."** → **"Project"**
4. Selecionar **"Import Git Repository"**
5. Buscar por `MatematicaFacil` ou `raulvilera/matematicafacil`
6. Clicar em **"Import"**

---

## ⚙️ Passo 3: Configurar o Projeto

Vercel vai mostrar uma tela de configuração:

### Framework
- ✅ Já detecta como **Vite**

### Root Directory
```
./web
```
(Digite ou selecione)

### Build Command
```
npm run build
```
(Vercel já preenche automaticamente)

### Output Directory
```
dist
```
(Vercel já preenche automaticamente)

---

## 🔐 Passo 4: Adicionar Variáveis de Ambiente

Na tela de configuração, procure por **"Environment Variables"**:

Adicione:
```
VITE_SUPABASE_URL = https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY = sua-chave-publica-anon
```

Clique em **"Add"** para cada uma.

---

## 🚀 Passo 5: Deploy

1. Clique em **"Deploy"**
2. Aguarde ~2-3 minutos
3. ✅ Pronto! Sua plataforma está online!

Vercel vai mostrar a URL: `https://seu-projeto.vercel.app`

---

## ✅ Validar o Deploy

Após o deploy, teste:

1. Acesse a URL fornecida pelo Vercel
2. Faça login
3. Tente comprar um curso
4. Verifique o split 50/50 no dashboard

---

## 🔄 Deploy Automático

A partir de agora:
- ✅ Cada push para `main` faz deploy automático
- ✅ Sem ações manuais necessárias
- ✅ Vercel cuida de tudo

---

## 🌍 Domínio Customizado (Opcional)

Para usar seu próprio domínio:

1. No Vercel, projeto → **Settings** → **Domains**
2. Clique em **"Add"**
3. Digite seu domínio (ex: `matematicafacil.com`)
4. Siga as instruções para configurar DNS

---

## 🐛 Troubleshooting

### "Build failed"
- Verifique se as variáveis de ambiente foram adicionadas
- Certifique que `VITE_SUPABASE_URL` está correto
- Verifique se `./web` é o diretório raiz

### "Blank page after deploy"
- Abra DevTools (F12)
- Verifique o console por erros
- Certifique que as credenciais do Supabase estão corretas

### "API não funciona"
- Verifique se o `MP_ACCESS_TOKEN` está no Supabase Secrets
- Certifique que as Supabase Functions foram deployadas
- Teste direto na URL do Supabase: `https://seu-projeto.supabase.co/functions/v1/mp-webhook`

---

## 📊 Monitorar Deploy

No painel do Vercel:

✅ **Deployments** → Veja histórico de deploys  
✅ **Analytics** → Veja performance da plataforma  
✅ **Logs** → Veja erros em tempo real  
✅ **Functions** → Veja Supabase Functions  

---

## 🔗 Próximos Passos

Após o deploy estar funcionando:

1. ✅ Configure os sócios no Supabase
2. ✅ Deploy das Supabase Functions
3. ✅ Teste o fluxo completo de compra
4. ✅ Configure domínio customizado
5. ✅ Setup de analytics e monitoring

---

## 📱 URLs Importantes

Após deploy:

- **Plataforma:** `https://seu-projeto.vercel.app`
- **Admin Dashboard:** `https://seu-projeto.vercel.app/admin/splits`
- **Supabase:** `https://seu-projeto.supabase.co`
- **GitHub:** `https://github.com/raulvilera/MatematicaFacil`

---

## ✨ Pronto!

Sua plataforma agora está:
- ✅ Online e acessível
- ✅ Com deploy automático
- ✅ Rodando em infraestrutura global
- ✅ Pronta para receber clientes

**Parabéns! 🎉**
