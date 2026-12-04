# Diretrizes Permanentes — Família do Pudim (`F.D.P`)

Estas regras refletem decisões de arquitetura, UI/UX, acessibilidade e produção consolidadas para todo o projeto:

1. **Navegação Horizontal Acessível (Zero dependência de `Shift + Scroll`)**:
   - Toda lista ou barra horizontal com `overflow-x-auto` / `.no-scrollbar` (ex.: barra de categorias em `/cardapio` e filtros de categoria em `/admin/pdv`) deve utilizar o hook reutilizável `src/lib/use-horizontal-scroll.ts` com botões explícitos de navegação (`<` e `>`), `aria-label`, estados `disabled` nas extremidades, fades laterais indicando continuação, suporte a teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`) e arraste opcional por mouse sem capturar cliques normais.
   - Nunca usar `element.scrollIntoView()` para centralizar pílulas dentro de um trilho horizontal (pois pode rolar a janela verticalmente de forma inesperada); calcular o deslocamento via `getBoundingClientRect()` relativo ao trilho (`centerElement`).

2. **Responsividade Desktop & Mobile sem Corte**:
   - Painéis densos (`/admin/pdv`, `/admin/caixa`) e barras horizontais com controles laterais devem sempre usar `minmax(0, 1fr)` / `min-w-0 flex-1` para evitar estouro lateral.
   - Sempre validar visualmente em `1366x768` (notebooks de balcão) e `390x844` (mobile) garantindo `document.documentElement.scrollWidth <= window.innerWidth` e `scroll-mt-*` suficiente abaixo de barras fixas (`sticky top-0`).

3. **Acessibilidade (WCAG 2.1 AA)**:
   - Usar os tokens de tinta de alto contraste definidos em `src/app/globals.css` (`--color-muted`, `--color-accent-ink`, `--color-warning-ink`, `--color-success-ink`), nunca texto claro sobre fundo claro.
   - Garantir alvos clicáveis confortáveis (`40px+` em controles de navegação públicos no `/cardapio`), `:focus-visible`, `aria-current="location"` na categoria ativa e `<label className="sr-only">` em campos de busca.

4. **Produção Serverless (Vercel + Supabase)**:
   - Quando o Supabase estiver configurado, funções de leitura em `src/lib/data/repository.ts` (como `getActiveCampaign()`) retornam `null` ou `[]` quando vazias e **nunca** devem cair em fallback de escrita em disco (`readLocalStore()`), evitando erro `EROFS` em produção na Vercel.

5. **Segurança & Convenção de Pedidos (`FAM-`)**:
   - Códigos públicos de pedidos utilizam o prefixo `FAM-` (`FAM-<número>-<sufixo>` no catálogo público para impedir enumeração sequencial; `FAM-<número>` no balcão/PDV). Nunca reintroduzir `FDP-`.
   - As tabelas `public.orders` e `public.order_items` não permitem leitura ou escrita direta para `anon` via RLS (`public.is_staff()`); todo fluxo público passa pelas RPCs `SECURITY DEFINER` (`create_catalog_order_secure`, `get_public_order_by_code`, `count_campaign_orders_by_date`).
   - Novas rotas públicas/autenticadas em `src/app/api/` devem validar entrada com `zod`, usar `enforceRateLimit`, respeitar o guarda CSRF em `src/middleware.ts` e nunca retornar erros brutos do Postgres ao cliente.

