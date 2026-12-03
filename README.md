# Família do Pudim — Catálogo Online, Encomendas & Painel PDV (PWA)

Sistema próprio da confeitaria artesanal **Família do Pudim** (Volta Redonda - RJ), composto por Catálogo Online Público, Agendamento de Encomendas Sazonais (Natal) com autorização da loja e Painel Administrativo / PDV em PWA.

## Stack
- **Frontend & Backend:** Next.js (App Router + TypeScript + Tailwind CSS v4 + PWA)
- **Banco, Auth, Storage & Realtime:** Supabase (PostgreSQL + Row Level Security)
- **Hospedagem:** Vercel

## Rotas Principais
- `/` — Redireciona para `/cardapio` na Fase 1 (reservada para o Site Oficial na Fase 2)
- `/cardapio` — Catálogo Online Público (sacola, complementos, cálculo de frete por km/bairro e checkout)
- `/encomendas` — Fluxo 24h de Encomendas Sazonais (Natal 2026) com autorização da loja
- `/pedido/[codigo]` — Acompanhamento em tempo real do pedido + Pix copia-e-cola + resumo WhatsApp
- `/admin/login` — Autenticação individual por operador (`admin` / `operator`)
- `/admin/cardapio` — Gestão de Produtos, Código PDV, Ativo/Pausado em 1 clique, Categorias e Importador Consumer (`.xlsx`/`.csv`)
- `/admin/campanhas` — Gestão de Campanhas de Encomendas Sazonais

## Desenvolvimento Local
1. Copie `.env.example` para `.env.local` e preencha as variáveis do Supabase (ou deixe em branco para usar o armazenamento local em `.data/store.json`).
2. Instale as dependências e rode o servidor:
```bash
npm install
npm run dev
```
