# Família do Pudim — Catálogo Online, PDV & Gestão (PWA)

Sistema próprio da confeitaria artesanal **Família do Pudim** (Volta Redonda - RJ), reunindo Catálogo Online Público, Encomendas Sazonais, Painel Administrativo, PDV Rápido de Balcão, Controle de Caixa, Impressão 80mm e Relatórios Gerenciais.

## Stack
- **Frontend & Backend:** Next.js 15 (App Router + TypeScript + Tailwind CSS v4 + PWA)
- **Banco, Auth & Realtime:** Supabase (PostgreSQL + RLS endurecida + RPCs `SECURITY DEFINER`)
- **Hospedagem:** Vercel

## Rotas Principais
- `/` — Redireciona para `/cardapio` (reservada para o Site Oficial / Link Hub)
- `/cardapio` — Catálogo Online Público (busca, categorias com navegação por setas acessíveis, sacola, complementos, cálculo de frete e checkout)
- `/encomendas` — Agendamento 24h de Encomendas Sazonais (Natal) com controle de vagas por data
- `/pedido/[codigo]` — Acompanhamento do pedido (`FAM-<número>-<sufixo>`) + Pix copia-e-cola + resumo WhatsApp
- `/admin/login` — Autenticação individual por operador (`admin` / `operator`)
- `/admin/pdv` — PDV Rápido de Balcão com atalhos (`Enter`, `F2`, `Esc`), idempotência e comanda 80mm
- `/admin/pedidos` — Fila de Pedidos & Autorização de Encomendas em tempo real
- `/admin/caixa` — Abertura, Suprimento, Sangria, Fechamento e Histórico de Caixas + Resumo 80mm
- `/admin/cardapio` — Gestão de Produtos, Código PDV, Categorias (exclusão com transferência/cascata) e Importador Consumer (`.xlsx`/`.csv`)
- `/admin/campanhas` — Gestão de Campanhas Sazonais *(Admin)*
- `/admin/relatorios` — 5 Relatórios Gerenciais (Mais Vendidos, Pedidos, Itens, Caixas e Resumo Dia/Mês) + Exportação Excel/CSV + Impressão *(Admin)*
- `/admin/configuracoes` — Dados da loja, Pix, horário e gestão de operadores de caixa *(Admin)*

## Segurança Implementada
- **Prefixo de pedidos `FAM-`** com sufixo aleatório nos pedidos do catálogo público (`FAM-<num>-<4chars>`), evitando enumeração sequencial.
- **RLS sem acesso direto anônimo em `orders`/`order_items`**: leituras e criações públicas passam por RPCs validadas 100% no servidor (`create_catalog_order_secure`, `get_public_order_by_code`, `count_campaign_orders_by_date`), ocultando CPF e custo de produto.
- **Middleware & Headers**: proteção CSRF Same-Origin em `/api/*`, `X-Robots-Tag` no painel, Rate Limiting por IP (`login`, `orders`, `public tracker`, `delivery quote`), CSP, HSTS, `X-Frame-Options: DENY` e `nosniff`.

## Desenvolvimento Local
1. Copie `.env.example` para `.env.local` e preencha as variáveis do Supabase (ou deixe em branco para usar armazenamento local em `.data/store.json`).
2. Instale as dependências e rode o servidor:
```bash
npm install
npm run dev
```
