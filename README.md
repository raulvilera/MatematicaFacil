# Matemática Fácil — plataforma de cursos

Plataforma completa de venda e entrega de cursos, no modelo de Hotmart, Kiwify e HeroSpark, com marca própria.

## O que tem

**Loja**
- Catálogo com filtro por etapa, página de cada curso com conteúdo programático e aulas grátis de prévia.
- Carrinho com vários cursos, cupons de desconto e link de afiliado (`?ref=codigo`).
- Pagamento pelo Mercado Pago: PIX com QR Code na própria página, ou cartão em até 12x e boleto pelo Checkout Pro.

**Pagamento automático**
- O pedido e o preço são calculados no servidor (Edge Function `create-checkout`). Ninguém consegue alterar o valor pelo navegador.
- O Mercado Pago avisa a função `mp-webhook` com assinatura HMAC. A função consulta o pagamento na API, confere o valor e libera o curso na hora. Se houver estorno ou chargeback, o acesso é retirado.
- A função `check-payment` reconsulta o Mercado Pago pelo botão "Já paguei" e a cada 20 s na tela do pedido, para o caso de um webhook se perder.

**Área do aluno**
- Meus cursos, com progresso e botão "Continuar de onde parou".
- Player para YouTube (não listado), Vimeo, Google Drive ou .mp4, com material em PDF.
- Quiz corrigido no servidor, sem expor o gabarito.
- Comentários e dúvidas, com selo de "Professor" para a equipe.
- Certificado automático ao concluir as aulas, com página pública de verificação.
- Minha conta: dados pessoais, senha, pedidos e programa de afiliados com link e comissões.

**Painel do administrador** (`/admin`)
- Visão geral: faturamento, ticket médio, gráfico diário, cursos mais vendidos e pedidos pendentes.
- Cursos: criar e editar, módulos, aulas, quiz, ordem, rascunho ou publicado, preço "de/por" e dias de acesso.
- Vendas: filtros, busca, exportação em CSV, "Verificar" no Mercado Pago, "Recuperar" carrinho pelo WhatsApp ou e-mail e liberação manual.
- Alunos: busca, liberar ou remover cursos, progresso e promoção a administrador.
- Cupons: percentual ou valor fixo, limite de usos e validade.
- Afiliados: vendas, comissão por afiliado e "Marcar pago".
- Configurações: nome, contatos, comissão padrão e lista de e-mails administradores.

Os e-mails **demetriusgil286@gmail.com** e **raulvilera@gmail.com** viram administradores automaticamente ao criar a conta.

## Estrutura

```
supabase/migrations/   001_schema.sql, 002_security_functions.sql, 003_seed.sql
supabase/functions/    create-checkout, mp-webhook (verify_jwt = false), check-payment
web/                   site em React + Vite (publicado na Vercel)
```

## Configuração única

1. **Supabase → Edge Functions → Secrets**
   - `MP_ACCESS_TOKEN`: Access Token de produção do Mercado Pago (Suas integrações → sua aplicação → Credenciais de produção).
   - `MP_WEBHOOK_SECRET`: assinatura secreta do webhook (Suas integrações → Webhooks).
   - `SITE_URL`: endereço do site na Vercel.
2. **Mercado Pago → Suas integrações → Webhooks**
   - URL: `https://SEU-PROJETO.supabase.co/functions/v1/mp-webhook`
   - Evento: Pagamentos.
3. **Supabase → Authentication → URL Configuration**
   - Site URL: o endereço da Vercel.
   - Redirect URLs: `https://SEU-SITE/**`
4. **Vercel → Environment Variables**
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

Para testar sem cobrar de verdade, use primeiro o Access Token de **teste** do Mercado Pago.
