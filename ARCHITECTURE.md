# ARCHITECTURE

Kurio, marketplace de NFTs (desafio técnico frontend). Contratos, políticas, decisões, desvios e cortes. Setup, variáveis, credenciais, comandos e cenários estão no [README](README.md).

## 1. Visão e camadas

Não há backend. Um banco simulado único (`src/mocks/db`) é servido por handlers REST do MSW (Service Worker) e por um handler WebSocket (Socket.IO) sobre o mesmo estado. O app consome tudo como uma API real: `/api/v1` na mesma origem e `wss://realtime.kurio.invalid`.

Camadas: `src/routes` (rotas por arquivo, guards, metadados), `src/features/*` (cart, catalog, checkout, favorites, nft-detail, orders, profile, quote, session, wallets), `src/ui` (shell, shadcn/ui, skeletons), `src/http` (Axios, `ApiError`, endpoints tipados), `src/realtime` (socket, reconciliador, avisos), `src/contracts` (tipos, zod, `decimal`) e `src/mocks` (banco, handlers REST/WS, cenários, painel).

Regras: dados fictícios só em `src/mocks`; `features/` e `ui/` não importam `axios` nem `socket.io-client`; valores ETH são `string` decimal e as contas usam `@/contracts/decimal` (BigInt próprio, nunca `number`, para não perder precisão em 18 casas). Versões fixadas em `package-lock.json` (React 19, Vite 8, TypeScript 6, TanStack Router/Query, MSW 2.15, `socket.io-client` 4.8, Node 22).

## 2. Contratos REST

Base `/api/v1`; datas ISO-8601 UTC. Tipos em `src/contracts/api.ts`, handlers em `src/mocks/handlers/rest`. Headers: `Authorization: Bearer <token>` com sessão; `X-Guest-Cart-Id` sem sessão em `/cart*` e `/quotes`; `Idempotency-Key` obrigatório em `POST /orders`.

| Recurso   | Rotas                                                                                 | Papel                                                   |
| --------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Auth      | `POST /auth/register`, `/auth/login`; `GET /auth/session`; `POST /auth/logout`        | Sessão (201/200 com usuário e `cartAdjustments[]`); 204 |
| Catálogo  | `GET /nfts`, `/nfts/facets`, `/nfts/featured`, `/nfts/:id`                            | Público; detalhe traz `editions[]` e `version`          |
| Favoritos | `GET /me/favorites`; `PUT`/`DELETE /me/favorites/:nftId`                              | Autenticado; escrita idempotente (204)                  |
| Carrinho  | `GET /cart`; `POST /cart/items`; `PATCH`/`DELETE /cart/items/:nftId/:editionId`       | Sessão ou visitante                                     |
| Cupom     | `PUT`/`DELETE /cart/coupon`                                                           | Sessão ou visitante; grava `couponCode` no carrinho     |
| Cotação   | `POST /quotes`                                                                        | `Quote` com `issues[]`, `coupon.status` e `fingerprint` |
| Carteiras | `GET /me/wallets`; `PUT /me/wallets/:slot`; `POST`/`DELETE /wallet-connections[/:id]` | Principal e secundária; conexão `connected`/`rejected`  |
| Pedidos   | `POST /orders`; `GET /orders/:id`                                                     | `201 pending`, `200` em replay; 404 para pedido alheio  |
| Perfil    | `GET`/`PATCH /me/profile`; `PUT`/`DELETE /me/avatar`; `POST /me/password`             | Autenticado                                             |

Listagem (`GET /nfts`): `q`, `collection` e `network` (chave repetida), `priceMin`/`priceMax`, `tab=all|new|trending`, `sort=recent|price_asc|price_desc`, `page`, `pageSize=12`; ordem estável (critério e depois `id`).

Erro: `{ code, message, fieldErrors? }`, normalizado no cliente para `ApiError { kind: 'http'|'network'|'timeout'|'canceled', status?, code, message, fieldErrors? }`. Rede, timeout e 5xx viram `TRANSIENT`; cancelamento não aparece na UI.

Códigos principais: 401 `UNAUTHENTICATED`, `SESSION_EXPIRED`, `INVALID_CREDENTIALS` (separa credencial errada de sessão expirada); 403/404 `FORBIDDEN`, `NOT_FOUND`; 409 `AVAILABILITY_CONFLICT`, `EMAIL_TAKEN`, `USERNAME_TAKEN`, `QUOTE_STALE`, `IDEMPOTENCY_CONFLICT`, `WALLET_DISCONNECTED`; 422 `VALIDATION`, `COUPON_INVALID`, `COUPON_EXPIRED`; rede/5xx `TRANSIENT`.

## 3. Eventos Socket.IO

Opções em `src/realtime/socket.ts`: `transports: ['websocket']`, `autoConnect: false`, reconexão 500 a 2000 ms, `auth: { token }` com sessão (token inválido no handshake vira visitante). Só servidor para cliente, sem ack. Envelope: `{ id, type, resource: { type, id }, version, occurredAt, audience, data }`; `version` é monotônica por recurso e igual à de `Nft.version`/`Order.version`.

| Evento          | Audiência   | `data`                                                                |
| --------------- | ----------- | --------------------------------------------------------------------- |
| `nft.updated`   | `public`    | `{ priceFrom, previousPrice?, editions: [{ id, price, available }] }` |
| `order.updated` | `user:<id>` | `{ status, txHash?, explorerUrl?, rejectReason?, settledAt? }`        |

## 4. Sessão e isolamento por usuário

Token opaco em `localStorage` (`kurio:session`), recuperado no boot por `GET /auth/session`. Um 401 `SESSION_EXPIRED` (o interceptor ignora login e cadastro) leva a `/login?redirect=<rota>&reason=expired`.

Logout e troca de usuário (`src/features/session/clear-private-state.ts`): logout na API, desconexão do socket com remoção de listeners, `cancelQueries` e `clear` de todo o cache, remoção de `kurio:u:<uid>:*`, dedupe do reconciliador zerado e navegação para `/`. O reconciliador também descarta eventos de audiência que não seja `public` nem o usuário atual (defesa em profundidade). O rascunho do checkout é restaurado no relogin do mesmo usuário e descartado para outro.

## 5. Carrinho

O carrinho do visitante vive no servidor simulado, identificado por `guestCartId` (`kurio:guestCartId`); visitante e usuário usam o mesmo caminho (REST + Query). No login ou cadastro o cliente envia o `guestCartId` e o servidor funde somando quantidades limitadas ao disponível (`src/mocks/db/merge-cart.ts`), devolvendo `cartAdjustments[]` anunciados em `aria-live`. Depois o id é descartado; no logout nasce um carrinho vazio. O cupom fica persistido no carrinho (sobrevive a refresh e relogin, e a cotação traz seu status). A cotação é só referência de preço: o servidor revalida na criação do pedido (`QUOTE_STALE` se divergir).

## 6. Cache (TanStack Query)

Chaves em `src/app/query-keys.ts`, sempre com escopo: `['public', ...]`, `['guest', cartId]` ou `['user', uid]`; nenhuma chave privada existe sem `uid`/`cartId`.

| Tema        | Política (`src/app/query-client.ts`)                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Frescor     | `staleTime` 30 s, refetch ao focar a janela e ao reconectar; pedido com `staleTime` 0; mutations sem retry                     |
| Retry       | Nunca em 4xx nem cancelamento; rede, timeout e 5xx até 2 vezes                                                                 |
| Ordem       | Chave com parâmetros e `AbortSignal` repassado ao Axios descartam respostas fora de ordem                                      |
| Invalidação | Mutations de carrinho/cupom invalidam carrinho e cotação; `nft.updated` invalida catálogo, facetas, carrinho e cotação ativos  |
| Facets      | `keepPreviousData`: sem piscar nem zerar o scroll do drawer durante a atualização                                              |
| Favoritos   | Update otimista com rollback em erro; consulta separada, combinada na UI com o catálogo público (sem vazamento entre usuários) |

## 7. Reconciliação REST e Socket.IO

Só o reconciliador (`src/realtime/reconciler.ts`) escreve no cache a partir de eventos, porque o REST segue sendo a verdade. Para cada evento: (1) descarta audiência que não seja `public` nem do usuário atual; (2) dedupe por `id` (até 500 por sessão); (3) descarta `version` menor ou igual à conhecida do recurso (vinda de eventos e de respostas REST); (4) pedido `confirmed`/`rejected` não regride; (5) aplica: `nft.updated` faz patch do detalhe e invalida os recursos dependentes, avisando "anterior para novo" ou "esgotado"; `order.updated` faz patch do pedido.

Na reconexão, os recursos ativos são refeitos por REST e a UI mostra "Reconectando…/Reconectado". Sem polling: `GET /orders/:id` no mount, na reconexão e em `order.updated`.

**Transporte.** O MSW intercepta `globalThis.WebSocket` no thread principal (não usa o Service Worker para isso) e `@mswjs/socket.io-binding` fala Engine.IO sobre ele; funciona igual em dev, preview e deploy estático. Limitações: só WebSocket (sem long-polling); o `engine.io-client` captura `WebSocket` ao carregar, então `src/main.tsx` inicia os mocks, importa o socket dinamicamente, conecta com a sessão persistida e só então renderiza. A queda simulada fecha o transporte (`client.close()`), que dispara a reconexão; um pacote de disconnect a desligaria.

## 8. Checkout, pedido e idempotência

Máquina de estados (`src/features/checkout/checkout-machine.ts`): `editing`, `reviewing`, `revalidating`, `stale`, `submitting`, `verifying`. A chave de idempotência nasce ao entrar em `submitting` e é persistida no rascunho antes do envio; timeout, rede, 5xx e refresh reenviam a mesma chave. Chave nova só após 4xx definitivo (`QUOTE_STALE`, `VALIDATION`, `WALLET_DISCONNECTED`) ou recusa com nova tentativa explícita.

No mock: a mesma chave recupera o mesmo pedido (200); chave com conteúdo diferente gera `IDEMPOTENCY_CONFLICT`; chave nova recota e, se o preço divergir, devolve `QUOTE_STALE` (o cliente refaz `POST /quotes` e mostra o diff). O recibo só aparece com status `confirmed` vindo da simulação; a confirmação baixa a disponibilidade (emitindo `nft.updated`) e remove do carrinho só o comprado.

## 9. Mocks

Handlers REST (`src/mocks/handlers/rest`) e WS (`handlers/ws.ts`) operam sobre `src/mocks/db`, persistido para sobreviver a refresh. Cenários declarativos (`src/mocks/scenarios/definitions.ts`) usam PRNG de seed fixa. Controles `?scenario`, `?reset=1`, `?panel=0|1` e `window.__kurioMock` (`src/mocks/control.ts`) estão descritos no README. O painel de cenários é ferramenta de demonstração, carregada por import dinâmico: monta só em dev ou com `?panel=1` em produção; `?panel=0` o oculta sempre. `__kurioMock` só muta o banco e emite pelo handler WS; a UI recebe por `socket.io-client`.

## 10. Decisões de UX

- Tema escuro único; skeleton com shimmer (respeita `prefers-reduced-motion`); vazio e erro com "Tentar novamente"; foco visível; erros por `aria-describedby`; avisos em `aria-live`.
- Itens fora de escopo do Figma ficam idênticos e inertes (`<button>` com aviso acessível, nunca `<a href="#">`). Filtros: o drawer mobile aplica por rascunho ("Aplicar filtros"); a sidebar desktop é reativa e atualiza a URL a cada clique.
- "Mercado" leva a `/#catalogo` (rola e foca a seção; só ele fica ativo). Filtro, aba, ordenação e busca no Início não resetam o scroll; rota nova abre no topo.
- Fechar o modal de login volta ao Início (modal no desktop, tela cheia no mobile). Painel de cenários só em dev (em produção, `?panel=1`). Favoritos com toggle otimista.

## 11. Desvios e cortes

- **Figma:** ícones `lucide-react` no lugar de Iconly Curved; cores semânticas (sucesso, erro, aviso) propostas e tipografia estimada; dados inconsistentes entre telas substituídos pelos do mock.
- **Frames ausentes** (desktop de Início, Detalhe e Carrinho; tablet; estados de erro, vazio, carregando, pedido pendente/recusado e confirmação mobile): seguem o padrão das telas desenhadas.
- **Medidas do Figma sem token:** `size-[88px]`, `rounded-t-[40px]`, imagens 138/58 px e círculos 260/200 px do carrossel, `pt-[132px]`/`mt-[86px]` (login mobile), `mt-[30px]` (grade); ficam literais.
- **Fidelidade:** "Ordenar por" visível no Início mobile; Pagamento mobile com mais blocos; Carrinho e Detalhe mobile com controles próprios estado logado do cabeçalho fora do frame. Rodapé com ajuste de A11y (contraste, `role="group"`, rótulo "in LinkedIn"). O hero é carrossel (não foi cortado).
- **Outros:** timeout por `AbortController` + `setTimeout` (`VITE_HTTP_TIMEOUT_MS`), não pelo relógio do Playwright; a API usa chave repetida e a URL do app, o serializador do TanStack Router.

**Limitações.** Estado dos mocks por aba (eventos não cruzam abas). `setOffline` do Playwright não afeta o MSW; queda simulada por `dropRealtime()`/`restoreRealtime()`. Navegação privada pode bloquear o Service Worker. Avatar reduzido a 256 px WebP para caber no `localStorage`. Baselines visuais por plataforma (`tests/e2e/__screenshots__/{platform}/...`, só `darwin`; em outro SO, `npm run test:e2e:update`). Título e `meta description` por rota são aplicados por `usePageMeta` no cliente: crawlers sem JS veem só os valores base; sem SSR/prerender.

## 12. Lighthouse

3 execuções por combinação, build de produção em `localhost:4173` com `?panel=0`. Lighthouse 13.6.0, Chromium 159 headless, Apple M2 Pro, Node 22 (mobile: 4x CPU e 4G lento simulados). Fonte: `lighthouse/summary.json`; reprodução: `npm run lighthouse`. Metas: Perf 90, A11y 95, BP 95, SEO 90.

| Página  | Perfil  | Perf            | A11y | BP  | SEO | LCP ms | CLS   | TBT ms |
| ------- | ------- | --------------- | ---- | --- | --- | ------ | ----- | ------ |
| Início  | mobile  | **85** (abaixo) | 100  | 100 | 100 | 4380   | 0,016 | 44     |
| Início  | desktop | 99              | 100  | 100 | 100 | 998    | 0     | 0      |
| Detalhe | mobile  | **88** (abaixo) | 100  | 100 | 100 | 3981   | 0     | 3      |
| Detalhe | desktop | 99              | 100  | 100 | 100 | 904    | 0     | 0      |

**Perf mobile abaixo da meta.** Só o LCP pesa. O caminho crítico é HTML da SPA, chunk principal (~633 kB, ~205 kB gzip), start do MSW/Service Worker, `GET /api/v1/nfts` e por fim a imagem LCP, que não é descobrível no HTML inicial mesmo com `fetchPriority=high` tudo sob o throttling mobile. Já ativos: code splitting por rota e `fetchPriority` na imagem LCP. MSW e tempo real são requisito e não foram desligados para a auditoria; no desktop o mesmo caminho dá 99. Melhoria futura: dividir o chunk principal e antecipar o start do MSW.

## 13. Eliminatórios e evidência

| Eliminatório                        | Evidência                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) stack com uso efetivo           | `src/routes/`, `src/http/` (Axios), `src/realtime/socket.ts`, `src/mocks/` (MSW), `src/ui/` (Tailwind e shadcn/ui), `playwright.config.ts`, `lighthouse/config.json`                  |
| (b) fluxos funcionais               | `tests/e2e/03-auth-session`, `05-cart`, `06-purchase-happy`, `07-order-failures`, `08-profile`, `08-wallets-secondary`, assertando o banco via `window.__kurioMock`                   |
| (c) compra só com resposta simulada | `src/features/checkout/components/payment-page.tsx`; `06-purchase-happy` e `07-order-failures` (recusa e timeout não confirmam)                                                       |
| (d) isolamento por usuário          | `tests/e2e/03-auth-session.spec.ts` (troca A para B e logout: B não vê carrinho, nome nem armazenamento de A); `src/features/session/clear-private-state.ts`                          |
| (e) eventos via Socket.IO           | `src/mocks/handlers/ws.ts`, `src/realtime/socket.ts`; `tests/e2e/00-realtime-spike`, `04-realtime-patches`, `04-realtime-reconnect`, `09-realtime-checkout`, `10-realtime-resilience` |
| (f) E2E executáveis                 | `npm run test:e2e` (projects `desktop` e `mobile`, com regressão visual em `tests/e2e/visual.spec.ts`)                                                                                |
