# ARCHITECTURE

Kurio, marketplace de NFTs (desafio técnico frontend). Este documento resume contratos, políticas, decisões, desvios e cortes. Setup, variáveis, credenciais e comandos estão no [README](README.md). A especificação completa fica em `.claude/docs/` ([SDD](.claude/docs/03-SDD.md), [TSD](.claude/docs/04-TSD.md), [ADRs](.claude/docs/adr/)); aqui não é repetida.

## 1. Visão e camadas

Não há backend. Um banco simulado único em `src/mocks/db` é servido por handlers REST do MSW (Service Worker) e por um handler WebSocket (Socket.IO) sobre o mesmo estado. O app consome tudo como se fosse uma API real, na mesma origem (`/api/v1`) e em `wss://realtime.kurio.invalid`.

| Camada | Pasta | Papel |
|---|---|---|
| Rotas | `src/routes` | Rotas por arquivo (TanStack Router), guards e metadados da página |
| Features | `src/features/*` | cart, catalog, checkout, favorites, nft-detail, orders, profile, quote, session, wallets |
| UI | `src/ui` | shell, componentes shadcn/ui e skeletons |
| HTTP | `src/http` | Axios, normalização de erro (`ApiError`), endpoints tipados |
| Tempo real | `src/realtime` | socket, reconciliador, avisos e estado de conexão |
| Contratos | `src/contracts` | tipos de API/eventos/erros, zod, `decimal` (BigInt) |
| Mocks | `src/mocks` | banco, handlers REST/WS, cenários, painel |

Regras mantidas: dados fictícios só em `src/mocks`; `features/` e `ui/` não importam `axios` nem `socket.io-client`; valores ETH são `string` e as contas usam `@/contracts/decimal` (ADR 0007).

## 2. Stack e versões

Versões instaladas (fixadas em `package-lock.json`): React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, TanStack Router 1.170.x e Query 5.108.x, Axios 1.21.x, `socket.io-client` 4.8.4, MSW 2.15.0, `@mswjs/socket.io-binding` 0.2.0, Tailwind 4.3.x, zod 4.6.x, react-hook-form 7.92.x, Vitest 5.1.x, Playwright 1.65.x, Lighthouse 13.6.0, Node 22 (`engines`). Toolchain em [ADR 0006](.claude/docs/adr/0006-toolchain-vite-npm-rotas-por-arquivo.md).

## 3. Contratos REST

Base `VITE_API_BASE_URL=/api/v1`. Datas ISO-8601 UTC; ETH em string decimal. Fonte normativa: TSD-03; tipos em `src/contracts/api.ts`; handlers em `src/mocks/handlers/rest`.

Headers: `Authorization: Bearer <token>` com sessão; `X-Guest-Cart-Id` (UUID em `kurio:guestCartId`) sem sessão em `/cart*` e `/quotes`; `Idempotency-Key` obrigatório em `POST /orders`.

Erro: `{ code, message, fieldErrors? }`, normalizado no cliente para `ApiError { kind: 'http'|'network'|'timeout'|'canceled', status?, code, message, fieldErrors? }`. Rede, timeout e 5xx viram `TRANSIENT`; cancelamento não aparece na UI. Códigos (`src/contracts/errors.ts`): `VALIDATION`, `SESSION_EXPIRED`, `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `FORBIDDEN`, `NOT_FOUND`, `AVAILABILITY_CONFLICT`, `EMAIL_TAKEN`, `USERNAME_TAKEN`, `QUOTE_STALE`, `IDEMPOTENCY_CONFLICT`, `WALLET_DISCONNECTED`, `COUPON_INVALID`, `COUPON_EXPIRED`, `TRANSIENT`.

| Endpoint | Auth | Resposta | Erros principais |
|---|---|---|---|
| `POST /auth/register` | não | 201 sessão, usuário, `cartAdjustments[]` | 422, 409 `EMAIL_TAKEN`/`USERNAME_TAKEN` |
| `POST /auth/login` | não | 200 (igual ao cadastro) | 401 `INVALID_CREDENTIALS`, 422 |
| `GET /auth/session` | sim | 200 `{user, expiresAt}` | 401 `UNAUTHENTICATED`/`SESSION_EXPIRED` |
| `POST /auth/logout` | sim | 204 (idempotente) | |
| `GET /nfts`, `/nfts/facets`, `/nfts/featured` | não | página, facetas, destaques | 422, `TRANSIENT` |
| `GET /nfts/:id` | não | `Nft` com `editions[]` e `version` | 404 |
| `GET /me/favorites`; `PUT`/`DELETE /me/favorites/:nftId` | sim | lista; 204 idempotente | 401, 403, 404 |
| `GET /cart`; `POST /cart/items`; `PATCH`/`DELETE /cart/items/:nftId/:editionId` | sessão ou guest | `Cart` | 409 `AVAILABILITY_CONFLICT`, 404, 422 |
| `PUT`/`DELETE /cart/coupon` | sessão ou guest | `Cart` (grava `couponCode`) | 422 `COUPON_INVALID`/`COUPON_EXPIRED` |
| `POST /quotes` | sessão ou guest | `Quote` (`issues[]`, `coupon.status`, `fingerprint`) | 401, `TRANSIENT` |
| `GET /me/wallets`; `PUT /me/wallets/:slot` | sim | principal e secundária; upsert | 422 |
| `POST /wallet-connections`; `DELETE /wallet-connections/:id` | sim | 201 `connected`/`rejected`; 204 | 422, 404 |
| `POST /orders` | sim + `Idempotency-Key` | 201 `pending`; 200 em replay | 409 `IDEMPOTENCY_CONFLICT`/`QUOTE_STALE`/`WALLET_DISCONNECTED`, 422 |
| `GET /orders/:id` | sim | `Order` | 404 (inclusive pedido de outro usuário) |
| `GET`/`PATCH /me/profile`; `PUT`/`DELETE /me/avatar`; `POST /me/password` | sim | perfil; `{avatarUrl}`/204; 204 | 422, 409 |

Listagem (`GET /nfts`): `q`, `collection` e `network` repetidos, `priceMin`/`priceMax`, `tab=all|new|trending`, `sort=recent|price_asc|price_desc`, `page`, `pageSize=12`. Serialização por `URLSearchParams` próprio com chave repetida; ordem estável (critério e depois `id`).

## 4. Contrato de eventos (Socket.IO)

URL `wss://realtime.kurio.invalid` (TLD reservado, nunca resolve), path padrão. Opções do cliente em `src/realtime/socket.ts`: `transports: ['websocket']`, `autoConnect: false`, `reconnection: true`, `reconnectionDelay: 500`, `reconnectionDelayMax: 2000`, `auth: { token }` quando há sessão. Sem eventos cliente para servidor e sem ack.

| Evento | Audiência | `data` |
|---|---|---|
| `nft.updated` | `public` | `{ priceFrom, previousPrice?, editions: [{ id, price, available }] }` |
| `order.updated` | `user:<id>` | `{ status, txHash?, explorerUrl?, rejectReason?, settledAt? }` |

Envelope: `{ id, type, resource: { type, id }, version, occurredAt, audience, data }`. `version` é monotônica por recurso e a mesma de `Nft.version`/`Order.version`. Token inválido no handshake vira visitante (só `public`). A queda simulada fecha o transporte (`client.close()`), o que dispara a reconexão automática do cliente; um pacote de disconnect não serviria, pois a desliga.

## 5. Sessão e isolamento por usuário

(SDD-07, [ADR 0005](.claude/docs/adr/0005-sessao-isolamento-por-usuario-e-carrinho-do-visitante.md)) Token opaco em `kurio:session`; a sessão é recuperada no boot por `GET /auth/session`. Um 401 `SESSION_EXPIRED` (o interceptor ignora `/auth/login` e `/auth/register`) leva a `/login?redirect=<rota>&reason=expired`.

Logout e troca de usuário (`src/features/session/clear-private-state.ts`): logout na API; desconexão do socket com remoção dos listeners; `cancelQueries` e `clear` do cache inteiro; remoção de `kurio:u:<uid>:*`; dedupe do reconciliador zerado; navegação para `/` com `replace`. O reconciliador ignora eventos cuja audiência não seja `public` nem `user:<uid atual>` (defesa em profundidade). O contexto do checkout (`kurio:u:<uid>:checkout`) é restaurado no relogin do mesmo usuário e descartado para outro.

## 6. Carrinho do visitante e merge

O carrinho do visitante vive no servidor simulado, identificado por `guestCartId` (`kurio:guestCartId`); visitante e usuário usam o mesmo caminho (REST + Query). No login ou cadastro o cliente envia `guestCartId`; o servidor funde somando quantidades limitadas ao disponível (`src/mocks/db/merge-cart.ts`) e devolve `cartAdjustments[]`, anunciados pela região `aria-live`. O `guestCartId` é então descartado; no logout nasce um novo carrinho vazio. O cupom fica no carrinho (`Cart.couponCode`, [ADR 0008](.claude/docs/adr/0008-cupom-persistido-no-carrinho.md)).

## 7. Cache, retry e sincronização

Chaves em `src/app/query-keys.ts`, sempre com escopo: `['public', ...]` (catálogo, destaques, facetas, detalhe), `['guest', cartId]` ou `['user', uid]` (carrinho, cotação, favoritos, pedido, perfil, carteiras). Nenhuma chave privada existe sem `uid`/`cartId`.

Defaults (`src/app/query-client.ts`): `staleTime` 30 s, `refetchOnWindowFocus` e `refetchOnReconnect` ligados, mutations sem retry. `shouldRetry`: nunca refaz 4xx nem cancelamentos; rede, timeout e 5xx refazem até 2 vezes. Os `staleTime` por recurso do SDD-06 são referência; o padrão do cliente é o acima, com ajustes pontuais nas queries. Respostas fora de ordem são resolvidas pela chave com parâmetros e pelo `AbortSignal` repassado ao Axios. Favoritos são consulta separada e se combinam na UI com o catálogo público (sem vazamento entre usuários).

## 8. Reconciliação REST × Socket.IO

([ADR 0003](.claude/docs/adr/0003-reconciliacao-de-eventos-com-rest.md), `src/realtime/reconciler.ts`) Só o reconciliador escreve no cache a partir de eventos. Para cada evento:

1. Audiência: descarta o que não for `public` nem do usuário atual.
2. Dedupe: descarta `id` já visto (conjunto limitado a 500 por sessão).
3. Versão: descarta `version` menor ou igual à conhecida do recurso; a versão vem dos eventos e das respostas REST (`observeVersion`/`observeOrder`).
4. Terminal: um pedido `confirmed`/`rejected` não regride.
5. Aplica: `nft.updated` faz patch do detalhe e invalida carrinho, cotação, catálogo e facetas ativos, avisando "anterior para novo" ou "esgotado"; `order.updated` faz patch do pedido. O aviso é deduplicado por `id`.

Na reconexão, recursos ativos são refeitos e a UI mostra "Reconectando…/Reconectado". `QUOTE_STALE` não traz a nova cotação no corpo: o cliente refaz `POST /quotes` e mostra o diff.

## 9. Pedido e idempotência

([ADR 0004](.claude/docs/adr/0004-idempotencia-de-pedidos.md), `src/features/checkout/checkout-machine.ts`) Estados do cliente: `editing`, `reviewing`, `revalidating`, `stale`, `submitting`, `verifying`. A chave de idempotência é gerada ao entrar em `submitting` e persistida no rascunho do checkout antes do envio; a mesma chave é reenviada em timeout, rede, 5xx e refresh. Chave nova só após 4xx definitivo (`QUOTE_STALE`, `VALIDATION`, `WALLET_DISCONNECTED`) ou recusa com nova tentativa explícita. No mock: mesma chave e mesmo fingerprint devolve 200 com o mesmo pedido; fingerprint diferente dá 409 `IDEMPOTENCY_CONFLICT`; chave nova recota e, se divergir, 409 `QUOTE_STALE`. A confirmação (recibo) só aparece com status `confirmed` vindo da simulação; a confirmação baixa a disponibilidade (e emite `nft.updated`) e remove do carrinho só o comprado. Sem polling: `GET /orders/:id` no mount, na reconexão e em `order.updated`.

## 10. Mocks, cenários e determinismo

([ADR 0001](.claude/docs/adr/0001-mocks-msw-banco-simulado-e-cenarios.md)) Handlers REST (`src/mocks/handlers/rest`) e WS (`handlers/ws.ts`) operam sobre `src/mocks/db`, persistido para sobreviver a refresh. Cenários declarativos em `src/mocks/scenarios/definitions.ts` com PRNG de seed fixa (`20261128`): `default`, `S-01` a `S-09` (vazio, latência variável e fora de ordem, falhas 4xx/5xx, sessão expirada, conflito de cadastro, cupom, preço alterado/esgotado, timeout após criar pedido, pagamento confirmado/recusado).

- `?scenario=<id>` seleciona o cenário e `?reset=1` limpa o estado persistido; ambos são removidos da URL após aplicados (`src/mocks/control.ts`).
- `?panel=0` não monta o painel (usado no Lighthouse e nos testes visuais).
- `window.__kurioMock` expõe o controle: `reset`, `setScenario`, `updateNft`, `soldOut`, `dropRealtime`/`restoreRealtime`, `replayLastEvent`, `emitStale`, `settleOrder`, `expireSession`, `rejectNextConnection`, `disconnectWallet`, `listOrders`, `listCarts`.
- **Painel de cenários** (`src/mocks/panel`): botão "Cenários: <id>" (`aria-expanded`) que abre seletor de cenário e ações (resetar, derrubar e restaurar o realtime, reenviar o último evento, esgotar item e alterar preço do primeiro item do carrinho), com região `aria-live`. É ferramenta de demonstração, carregada por import dinâmico (chunk separado) e montada só com mocks ativos: por padrão apenas em `import.meta.env.DEV`; em build de produção só com `?panel=1`; `?panel=0` oculta sempre. **Decisão do usuário (28/11/2026, ADR 0009):** desvio do PRD Q-24 e do critério pós-deploy do TSD-11 "mudança de preço pelo painel", que passa a ser feita por `?panel=1` ou por `window.__kurioMock.updateNft`. `?scenario=`, `?reset=1` e `__kurioMock` seguem ativos em produção.

## 11. Transporte Socket.IO sobre MSW

([ADR 0002](.claude/docs/adr/0002-transporte-socketio-sobre-msw-websocket.md), SDD-13) O MSW intercepta `globalThis.WebSocket` no thread principal (não usa o Service Worker para isso) e o `@mswjs/socket.io-binding` fala Engine.IO/Socket.IO sobre ele; funciona igual em dev, preview e deploy estático.

- **Transporte:** apenas WebSocket interceptado, sem long-polling (`transports: ['websocket']`).
- **Ordem de inicialização** (`src/main.tsx`): 1) `startMocks()` (import dinâmico de `@/mocks/browser`); 2) import dinâmico de `@/realtime/socket`, porque o `engine.io-client` captura `WebSocket` ao carregar; 3) conexão com a sessão persistida; 4) painel (se habilitado); 5) render do React.
- **Versões testadas:** msw 2.15.0, `@mswjs/socket.io-binding` 0.2.0, `socket.io-client` 4.8.4.

## 12. Limitações

- **Limitações conhecidas (varredura 0080):** `?panel=0` some da URL ao mudar aba/busca/página (o schema de busca descarta chaves desconhecidas; manter exigiria alterar `src/contracts`); mensagem de credencial inválida e foco em body após erro no login; cupom sensível a caixa e espaços; `aria-pressed` inicial da miniatura da galeria; Qtd. não normaliza o valor digitado; teclas logo após o clique numa aba (~0,5 s) sem efeito até o router atualizar.
- **Abas:** o estado dos mocks é por aba; eventos não cruzam abas. Usar uma aba para demonstrar o tempo real.
- **`setOffline` do Playwright:** como o WebSocket é interceptado pelo MSW (não há rede real), a queda de conexão é simulada por `dropRealtime()`/`restoreRealtime()`, não por modo offline do navegador (limitação prevista no SDD-13).
- **Navegação privada:** alguns navegadores bloqueiam o Service Worker, o que impede os mocks.
- **Avatar:** o mock reduz a imagem a 256 px (lado maior) em WebP antes de persistir (`src/mocks/db/avatar.ts`), para não estourar a cota do `localStorage`.
- **Baselines visuais por plataforma:** os snapshots ficam em `tests/e2e/__screenshots__/{platform}/{project}/` e só existem para `darwin`. Em outro SO, gerar com `npm run test:e2e:update`. A imagem Docker do Playwright foi descartada por prazo.
- **SPA e meta description:** o `index.html` traz um `<title>`/description base; título e `meta name="description"` por rota são aplicados no cliente por `usePageMeta` (`src/lib/use-page-meta.ts`), logo só existem no DOM renderizado por JavaScript. Crawlers que não executam JS veem apenas os valores base. Não há SSR/prerender (fora do escopo).

## 13. Decisões de UX

Tema escuro único; skeleton com shimmer e dimensões do conteúdo (respeita `prefers-reduced-motion`); estados vazio e erro com "Tentar novamente"; foco visível; erros ligados ao campo por `aria-describedby`; avisos de tempo real e de carrinho pela região `aria-live`; itens fora de escopo do Figma ficam idênticos e inertes como `<button>` com aviso acessível, nunca `<a href="#">`; login e cadastro como modal no desktop e tela cheia no mobile; paginação mantém os dados anteriores com indicador de atualização; favoritos com toggle otimista. Verificação de layout em 390, 768 e 1440 px sem overflow.

- **"Mercado" e scroll:** "Mercado" (cabeçalho e breadcrumb do pagamento) leva a `/#catalogo`: o router rola até a seção "Catálogo de NFTs" e o foco vai para ela; só ele fica ativo (`includeHash`), não "Início". Filtro, aba, ordenação e busca no Início usam `resetScroll: false` (o router reseta o scroll em toda navegação por padrão); rota nova abre no topo.
- **Filtros:** no mobile o drawer aplica por rascunho (botão "Aplicar filtros"); no desktop a sidebar é reativa e atualiza a URL a cada clique. Ambos são decisão do projeto (o enunciado não prescreve). As facets mantêm o resultado anterior durante a atualização (`keepPreviousData`), sem piscar nem zerar o scroll do drawer. "Limpar filtros" só aparece com filtro ou busca ativos; sem eles o catálogo vazio mostra "Não há itens disponíveis no momento.".
- **Painel de cenários e login:** o painel só aparece em dev (ADR 0009; em produção, `?panel=1`). Fechar o modal de login volta ao Início, com o scroll restaurado.

## 14. Desvios do Figma

Lacunas do Figma estão em `tokens-design.md` §8 (frames desktop de Início, Detalhes e Carrinho ausentes; frame "Desktop / Carteiras" que contém o Perfil; estados ausentes; sem frame de tablet; cabeçalho sem estado logado). Desvios assumidos:

- **Ícones:** `lucide-react` no lugar de Iconly Curved.
- **Cores semânticas** (sucesso, erro, aviso) propostas, pois o Figma não as define.
- **Tipografia estimada** (fonte e escala), conforme tokens-design §2.
- **Telas e estados sem frame** (erro, vazio, carregando, tablet, pedido pendente/recusado, confirmação no mobile): seguem o padrão visual das telas desenhadas.
- **Rodapé (correção de A11y, desvio visual leve):** o texto-guia do campo de newsletter passou a `text-muted-foreground` (antes `text-price/70`, contraste insuficiente); o bloco de carteiras compatíveis virou `div role="group"` com rótulo (antes `p` com `aria-label`); o rótulo da rede social passou a "in LinkedIn", para casar o texto visível ("in") com o nome acessível. A aparência permanece praticamente igual ao Figma.
- **Fidelidade visual (task 0081), diferenças remanescentes:** "Ordenar por" segue visível no Início mobile (o Figma não a desenha; mover para o drawer mudaria o comportamento de aplicação); nome e preço ficam abaixo da moldura do card, como no frame; Pagamento mobile tem mais blocos que o frame (resumo, perfil, conexão); Carrinho e Detalhe mobile mantêm botões de quantidade e galeria com miniaturas próprios; estado logado do cabeçalho e item ativo "Mercado" do desktop não seguem o frame.
- **Medidas extraídas do Figma sem token (task 0081):** `size-[88px]` e `rounded-t-[40px]` (barra inferior), 138/58 px (imagens) e 260/200 px (círculos decorativos) no carrossel do Início, `pt-[132px]`/`mt-[86px]` (login e cadastro mobile) e `mt-[30px]` (deslocamento da coluna par da grade). Ficam como valores literais por não existirem na escala do tema.
- **Dados de exemplo:** valores inconsistentes entre telas do Figma (totais e quantidades) são substituídos pelos do mock.

## 15. Divergências em relação ao TSD (TSD-13)

- `INVALID_CREDENTIALS` (401) complementa a lista do SDD-04 para distinguir credencial inválida de sessão expirada sem acionar o interceptor.
- Cupom persistido no carrinho (`PUT`/`DELETE /cart/coupon`), com `coupon.status` também na cotação ([ADR 0008](.claude/docs/adr/0008-cupom-persistido-no-carrinho.md)).
- `QUOTE_STALE` sem a cotação no corpo: o cliente refaz `POST /quotes` (uma requisição a mais, sem mudar o envelope de erro).
- Arrays na URL de busca: a API usa chave repetida; a URL do app segue o serializador do TanStack Router. O SDD-03 escrevia `collection[]`.
- Timeout de requisição por `AbortController` + `setTimeout` (`VITE_HTTP_TIMEOUT_MS=5000`), e não pelo relógio simulado do Playwright; o cenário S-08 atrasa além disso.
- `?panel=0` no Lighthouse e no visual: o painel é ferramenta de demonstração, não funcionalidade; os mocks e o realtime ficam ativos nas medições.
- APIs de bibliotecas validadas na prática (spike e instalação): `auth` do handshake e ping no binding, code splitting por rota do plugin do Router (`autoCodeSplitting`), subsets do `@fontsource`.

## 16. Cortes de escopo (TSD-12)

Ordem de corte prevista no TSD-12, com o que de fato ocorreu:

| # | Item | Situação |
|---|---|---|
| 3 | Project `tablet` do Playwright (verificação manual em 768 px) | **Cortado.** `playwright.config.ts` tem só `desktop` (1440) e `mobile` (390, Pixel 7). 768 px é conferido manualmente. Motivo: prazo e custo de baselines extras |
| 7 | "Igual à carteira principal" | Mantido (`src/features/wallets/components/secondary-wallet.tsx`) |
| 6 | Hero estático em vez de carrossel (FR-01) | Não cortado (`src/features/catalog/components/hero.tsx`, com índice de carrossel testado) |

Os demais itens da lista (P2, smoke de deploy automatizado, testes unitários, painel reduzido) não foram registrados como cortados nesta entrega; a existência de testes unitários e do painel completo está na árvore do repositório. Esta tabela registra apenas os cortes confirmados no código.

## 17. Resultados do Lighthouse

Medição real, 3 execuções por combinação, build de produção em `http://localhost:4173` com `?panel=0`, Lighthouse 13.6.0, Chromium 159 headless, Apple M2 Pro, Node 22.22.3, throttling padrão (mobile simulate: 4x CPU, 4G lento; desktop preset). Fonte: [lighthouse/summary.json](lighthouse/summary.json) e [lighthouse/summary.md](lighthouse/summary.md); análise na seção "Resultados e justificativas" da task [0075](.claude/tasks/done/0075-lighthouse-medicao-completa-e-justificativas.md). Metas: Perf 90, A11y 95, BP 95, SEO 90.

| Página | Perfil | Perf | A11y | BP | SEO | LCP ms | CLS | TBT ms |
|---|---|---|---|---|---|---|---|---|
| Início | mobile | **85** (abaixo) | 100 | 100 | 100 | 4371 | 0,016 | 42 |
| Início | desktop | 99 | 100 | 100 | 100 | 1002 | 0 | 0 |
| Detalhe | mobile | **88** (abaixo) | 100 | 100 | 100 | 3980 | 0 | 2 |
| Detalhe | desktop | 99 | 100 | 100 | 100 | 903 | 0 | 0 |

A11y, BP e SEO atingem a meta nas quatro células (a A11y inicial, 87/93/95, foi corrigida no rodapé, nas abas do catálogo e no painel de filtros). **Único desvio: Performance mobile (85 e 88).** Só o LCP pesa; CLS e TBT estão dentro da meta.

**Causa** (decomposição registrada na seção "Resultados e justificativas" da task 0075, medida na rodada anterior, mesmo build): TTFB ~2 ms, atraso de carga do recurso 320 a 350 ms, download 6 a 28 ms, atraso de renderização ~40 ms. O caminho crítico é: HTML da SPA, chunk `index` (633 kB, 205 kB gzip), start do Service Worker/MSW (SDD-13), `GET /api/v1/nfts` e, por fim, a imagem LCP, que não é descobrível no HTML inicial mesmo com `fetchPriority=high`. Também reprovam `unused-javascript` (~150 KiB) e `render-blocking` (~150 ms). Tudo sob o throttling mobile do Lighthouse.

**Já aplicado:** code splitting por rota (`autoCodeSplitting`) e `fetchPriority` na imagem LCP. **Justificativa:** MSW e tempo real são requisito (NFR-05 veda desligá-los ou simplificar a página só para auditoria); no desktop o mesmo caminho dá 99. **Melhoria futura, não aplicada:** dividir o chunk `index` e antecipar o start do MSW. Reprodução: `npm run lighthouse`.

## 18. Conferência dos eliminatórios

Conferência feita em 28/11/2026 pela task [0078](.claude/tasks/0078-conferencia-dos-eliminatorios-e-suite-e2e-completa.md), sobre o working tree (ainda sem commit).

**Checkout limpo (NFR-10).** Cópia do working tree sem `node_modules`, `dist`, `.git`, `playwright-report` e `test-results`; nela, `npm ci` (lockfile bastou e permaneceu idêntico), `npm run check` (typecheck, lint e 699 testes unitários em 110 arquivos) e `npm run build` passaram, sem serviços privados.

**Suíte E2E (BR-37).** `npm run test:e2e` no repositório: 332 aprovados, 0 falhas, 32 ignorados por `test.skip` explícito (ações de hover no card só no desktop; drawer de filtros só abaixo de 1024 px; um caso de resiliência só no desktop). Projects `desktop` e `mobile`, incluindo a regressão visual (8 baselines `darwin` em `tests/e2e/__screenshots__/darwin/{desktop,mobile}/`, inicio, detalhe, carrinho e pagamento). Relatório HTML em `playwright-report/index.html`; traces só são gravados nas falhas (`retain-on-failure`), logo não houve nenhum nesta execução. Baselines no CI de outra plataforma exigem regeneração (limitação).

| Eliminatório (BR-20) | Evidência | Estado |
|---|---|---|
| (a) stack com uso efetivo | `src/routes/` (TanStack Router por arquivo), `useQuery`/`queryOptions` nas features, Axios nos clientes REST, `socket.io-client` em `src/realtime/socket.ts`, MSW em `src/mocks/` (`ws` de `msw` em `handlers/ws.ts`), Tailwind e shadcn/ui em `src/ui`; Playwright e Lighthouse com configuração versionada | Atendido |
| (b) fluxos funcionais | E2E-03 (cadastro/login/expiração), E2E-05 (carrinho e cupom), E2E-06 (compra até o recibo), E2E-07 (recusa, repetição, timeout), E2E-08 (perfil e carteiras), cada um assertando o estado do banco simulado via `window.__kurioMock` | Atendido |
| (c) compra só com resposta da simulação | `src/features/checkout/components/payment-page.tsx` (RN-11: recibo só com `confirmed` vindo da API); `06-purchase-happy.spec.ts` e `07-order-failures.spec.ts` (recusa e timeout não confirmam; um pedido por tentativa via `listOrders()`) | Atendido |
| (d) isolamento por usuário | `03-auth-session.spec.ts` ("troca A → B após expiração" e "logout de A e login de B": B não vê carrinho, nome nem armazenamento de A) | Atendido |
| (e) eventos via Socket.IO | `window.__kurioMock` (`src/mocks/control.ts`) só muta o banco e emite pelo handler WS do MSW; a UI recebe por `socket.io-client`; provado por `00-realtime-spike`, `04-realtime-patches`, `04-realtime-reconnect`, `09-realtime-checkout`, `10-realtime-resilience` e `src/mocks/handlers/ws.test.ts` | Atendido |
| (f) E2E executáveis | `npm run test:e2e`: 285 aprovados, 0 falhas | Atendido |

Nenhum eliminatório presente; nenhum achado impeditivo aberto.

**Checklist BR-24.** Código-fonte (`src/`) ok · lockfile (`package-lock.json`, versionado) ok · assets (`public/`) ok · mocks (`src/mocks/`) ok · fixtures (`src/mocks/fixtures/`) ok · testes (`tests/e2e/` e `*.test.ts`) ok · configurações de auditoria (`lighthouse/config.json`, `tools/lighthouse.mjs`, relatórios em `lighthouse/reports/`) ok · `README.md` presente (ainda cita "ARCHITECTURE.md (a ser publicado)": ajustar) · `ARCHITECTURE.md` ok · link do repositório: a registrar na entrega · URL pública: pendente (task 0079).

**Verificação manual em 768 px** (project `tablet` foi cortado; Chromium, viewport 768x1024, build de produção, `?panel=0`): `scrollWidth` igual a `clientWidth` (768) em Início, Detalhe e Carrinho, sem overflow horizontal. O gatilho "Filtros" fica visível, o drawer abre à direita com 384 px de largura, não gera overflow e fecha com Esc.

**Lighthouse reexecutado** após a mudança de `aria-label` do rodapé: A11y segue 100 nas quatro células; Performance, BP e SEO inalterados; LCP e TBT variam em poucos ms (tabela da seção 17 atualizada a partir de `lighthouse/summary.json`).

## 19. ADRs (status)

Todos constam como **proposto** no cabeçalho de cada arquivo, embora estejam implementados: [0001](.claude/docs/adr/0001-mocks-msw-banco-simulado-e-cenarios.md) mocks e cenários; [0002](.claude/docs/adr/0002-transporte-socketio-sobre-msw-websocket.md) transporte Socket.IO; [0003](.claude/docs/adr/0003-reconciliacao-de-eventos-com-rest.md) reconciliação; [0004](.claude/docs/adr/0004-idempotencia-de-pedidos.md) idempotência; [0005](.claude/docs/adr/0005-sessao-isolamento-por-usuario-e-carrinho-do-visitante.md) sessão e isolamento; [0006](.claude/docs/adr/0006-toolchain-vite-npm-rotas-por-arquivo.md) toolchain; [0007](.claude/docs/adr/0007-decimal-eth-bigint-proprio.md) decimal ETH; [0008](.claude/docs/adr/0008-cupom-persistido-no-carrinho.md) cupom no carrinho. Os arquivos não foram alterados (registro de divergência: status "proposto" desatualizado).
