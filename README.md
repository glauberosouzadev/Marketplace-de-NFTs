# Kurio — Marketplace de NFTs

Front-end de um marketplace de NFTs (desafio técnico). Catálogo, detalhe, carrinho, cotação, checkout, pedido com tempo real, favoritos, perfil e carteiras. Não há backend: a API REST e os eventos Socket.IO são simulados no navegador com MSW. Todos os dados e credenciais são fictícios.

- URL pública: <!-- TODO-0079: URL pública (remover este marcador) -->
- Arquitetura, contratos, políticas de sessão/carrinho/cache e decisões: `ARCHITECTURE.md`.

## Pré-requisitos

Node 22 ou superior (`engines` do `package.json`; `.nvmrc` = 22) e npm.

## Setup

```bash
npm ci
npm run dev
```

O app abre em `http://localhost:5173` (porta padrão do Vite) já com os mocks ativos. Entre em `/login` com uma credencial abaixo.

## Variáveis de ambiente

O arquivo `.env` versionado já traz os valores de desenvolvimento:

| Variável               | Valor                          | Efeito                                        |
| ---------------------- | ------------------------------ | --------------------------------------------- |
| `VITE_ENABLE_MOCKS`    | `true`                         | Liga MSW (REST + Socket.IO) e o painel        |
| `VITE_API_BASE_URL`    | `/api/v1`                      | Base das chamadas REST                        |
| `VITE_WS_URL`          | `wss://realtime.kurio.invalid` | Endereço do Socket.IO (interceptado pelo MSW) |
| `VITE_HTTP_TIMEOUT_MS` | `5000`                         | Timeout HTTP (o cenário S-08 atrasa 6000 ms)  |

## Credenciais fictícias

| Usuário           | E-mail             | Senha          |
| ----------------- | ------------------ | -------------- |
| Ana Colecionadora | `ana@kurio.test`   | `Kurio@2026`   |
| Bruno Criador     | `bruno@kurio.test` | `Colecao#2026` |

Ana tem duas carteiras (principal e secundária); Bruno tem uma. Cupons: `KURIO10` (válido, 10%), `EXPIRADO20` (expirado), `PAUSADO15` (inválido); qualquer outro código também é inválido. Combinação de filtros sem resultado: coleção "Utilidade" + rede Solana.

### Endereços de carteira para testar

A validação (`src/features/wallets/validation.ts`) é feita pela rede selecionada: Ethereum e Polygon exigem `0x` + 40 hexadecimais; Solana exige base58 de 32 a 44 caracteres (sem `0`, `O`, `I`, `l`). Um endereço EVM é rejeitado na rede Solana e vice-versa. Apelido e endereço repetidos mostram erro.

| Rede              | Exemplo válido                                 |
| ----------------- | ---------------------------------------------- |
| Ethereum, Polygon | `0x71C7656EC7ab88b098defB751B7401B5f6d8976F`   |
| Solana            | `7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU` |

## Comandos

| Comando                   | O que faz                                                                      |
| ------------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`             | Servidor de desenvolvimento com mocks                                          |
| `npm run build`           | Build de produção em `dist/` (mocks seguem ativos pelo `.env`)                 |
| `npm run preview`         | Serve o build em `http://localhost:4173`                                       |
| `npm run typecheck`       | `tsc --noEmit` para `tsconfig.app.json` e `tsconfig.node.json`                 |
| `npm run lint`            | ESLint                                                                         |
| `npm run format`          | Prettier (`--write`)                                                           |
| `npm run test:unit`       | Testes unitários (Vitest)                                                      |
| `npm run test:e2e`        | Playwright (sobe `build` + `preview` na porta 4173; projetos desktop e mobile) |
| `npm run test:e2e:update` | Regrava as baselines visuais (`--update-snapshots`)                            |
| `npm run test:e2e:report` | Abre o relatório HTML do Playwright                                            |
| `npm run lighthouse`      | `npm run build` + `node tools/lighthouse.mjs`                                  |
| `npm run check`           | `typecheck` + `lint` + `test:unit`                                             |

Na primeira execução do Playwright instale o navegador: `npx playwright install chromium` (o script do Lighthouse usa o Chromium do Playwright).

### Lighthouse

`tools/lighthouse.mjs` sobe `vite preview` na porta 4173 (`--strictPort`), mede as páginas e perfis de `lighthouse/config.json` (início e detalhe `/nft/nft-001`, ambos com `?panel=0`; perfis mobile e desktop; 3 execuções cada; metas: performance 90, acessibilidade 95, boas práticas 95, SEO 90) e grava relatórios HTML/JSON em `lighthouse/reports/<data>/`, além de `lighthouse/summary.json` e `lighthouse/summary.md`. Flags opcionais (repassadas após `--`):

```bash
npm run lighthouse -- --runs=1 --pages=inicio --profiles=mobile
npm run lighthouse -- --url=https://exemplo.invalid   # ou BASE_URL=...; mede uma URL já publicada, sem subir o preview
```

`--pages` e `--profiles` aceitam nomes separados por vírgula (`inicio`, `detalhe`; `mobile`, `desktop`). O painel é desligado com `?panel=0` porque é ferramenta de demonstração.

## Testes E2E

Playwright com Chromium, projetos `desktop` e `mobile`, relatório HTML (`npm run test:e2e:report`) e traces nas falhas. Specs em `tests/e2e/`:

| #   | Cenário do enunciado                                             | Arquivo                                                                                     |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Busca, filtros, ordenação, paginação e histórico                 | `01-catalog-url-state.spec.ts`                                                              |
| 2   | Detalhe por acesso direto e NFT inexistente                      | `02-nft-detail-direct.spec.ts`                                                              |
| 3   | Cadastro, login, expiração, logout e troca de usuário            | `03-auth-session.spec.ts`                                                                   |
| 4   | Favoritos com falha de mutation                                  | `04-favorites.spec.ts`                                                                      |
| 5   | Carrinho, cupom, persistência e login                            | `05-cart.spec.ts`                                                                           |
| 6   | Compra completa até o recibo                                     | `06-purchase-happy.spec.ts` (e `06-payment-wallet`, `07-payment-order`, `08-order-receipt`) |
| 7   | Falha de pagamento, clique repetido e timeout com o mesmo pedido | `07-order-failures.spec.ts`                                                                 |
| 8   | Perfil, avatar, senha e carteiras                                | `08-profile.spec.ts`, `08-wallets-secondary.spec.ts`, `09-wallets.spec.ts`                  |
| 9   | Preço e disponibilidade via Socket.IO no checkout                | `09-realtime-checkout.spec.ts` (e `04-realtime-patches`)                                    |
| 10  | Eventos duplicados/antigos, desconexão e retomada                | `10-realtime-resilience.spec.ts`, `04-realtime-reconnect.spec.ts`                           |
| 11  | Teclado, foco e validação                                        | `11-a11y-keyboard.spec.ts`                                                                  |
| 12  | Skeleton, falha e nova tentativa                                 | `12-skeleton-retry.spec.ts`                                                                 |
| -   | Regressão visual                                                 | `visual.spec.ts`                                                                            |
| -   | Complementares                                                   | `14-panel-title`, `15-scroll-preservation`, `16-filters-stability`, `17-input-fixes`        |

## Painel de cenários e parâmetros de URL

Com mocks ativos, no `npm run dev` (ou na versão publicada com `?panel=1`), um painel flutuante "Cenários: <id>" aparece no canto inferior esquerdo. Abra-o para escolher o cenário, resetar o estado, derrubar/restaurar o tempo real, reenviar o último evento, esgotar o primeiro item do carrinho ou alterar o preço dele (ETH).

Parâmetros de URL, aplicados na carga e removidos da barra em seguida (exceto `panel`). Na versão publicada (Vercel/build de produção) o painel visual não aparece e não é baixado; cenário e reset funcionam por URL e por `window.__kurioMock`:

| Parâmetro      | Efeito                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| `?scenario=ID` | Ativa o cenário (`default`, `S-01` a `S-09`); ID inexistente é ignorado |
| `?reset=1`     | Limpa o estado persistido e volta ao seed                               |
| `?panel=1`     | Monta o painel em build de produção/preview (no dev ele já monta)       |
| `?panel=0`     | Não monta o painel em nenhum modo (Lighthouse e testes visuais)         |

Exemplo: `http://localhost:5173/?reset=1&scenario=S-03`. Na versão publicada: `https://<site>/?reset=1&scenario=S-03` (sem painel); para ver o painel, acrescente `&panel=1`.

Para automação, `window.__kurioMock` expõe o controle (usado pelo Playwright): `reset`, `setScenario`, `updateNft`, `soldOut`, `dropRealtime`, `restoreRealtime`, `replayLastEvent`, `emitStale`, `settleOrder`, `expireSession`, `rejectNextConnection`, `disconnectWallet`, `listOrders`, `listCarts`.

## Cenários S-01 a S-09

Use `?reset=1&scenario=ID` (ou o painel) e siga o passo. O cenário `default` tem latência curta, sem falhas, e o pedido é liquidado pelo controle.

| ID   | Cenário                                    | Como reproduzir                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-01 | Sucesso e resultado vazio                  | Ative e abra o catálogo: lista vazia. Fora dele, filtre coleção "Utilidade" + rede Solana para o vazio por filtros.                                                                                                                                                                                                              |
| S-02 | Latência variável, respostas fora de ordem | Ative; troque filtros/busca e abra detalhes rapidamente (100 a 2500 ms nas rotas de lista e detalhe, seed fixa). O resultado exibido é o último pedido.                                                                                                                                                                          |
| S-03 | Falha de conexão e HTTP 4xx/5xx            | Ative e abra o catálogo: 503 nas 4 primeiras chamadas de lista/detalhe, offline em facets e timeout em destaques; use "Tentar novamente". Também afeta carteiras, favoritos e cotação (400 na 1a).                                                                                                                               |
| S-04 | Sessão expirada e acesso não autorizado    | Ative, entre e acesse uma rota protegida (ex.: `/perfil`): a sessão em cache só expira na carga fria da página (F5 ou URL direta) ou ao consultar `GET /auth/session`; navegar pelo menu logo após entrar não redireciona. Para ver o redirecionamento, recarregue a rota protegida. Alternativa: `__kurioMock.expireSession()`. |
| S-05 | Conflito de cadastro e validação           | Em `/cadastro`, use e-mail `ana@kurio.test` ou usuário `ana.colecionadora`: conflito de e-mail/usuário; envie campos inválidos para validação.                                                                                                                                                                                   |
| S-06 | Cupom inválido ou expirado                 | No carrinho, aplique `EXPIRADO20` (expirado), `PAUSADO15` ou qualquer outro código (inválidos); `KURIO10` é o válido.                                                                                                                                                                                                            |
| S-07 | Preço alterado ou edição esgotada          | Ative com itens no carrinho e siga ao pagamento: a cotação acusa preço alterado. Ou use o painel: "Alterar" preço / "Esgotar 1o item do carrinho".                                                                                                                                                                               |
| S-08 | Timeout após criar o pedido                | Ative, finalize a compra: o pedido é criado, a resposta estoura o timeout; ao reenviar, a mesma chave de idempotência recupera o pedido.                                                                                                                                                                                         |
| S-09 | Pagamento confirmado e recusado            | Ative (latência de 400 ms) e finalize a compra: a liquidação simulada confirma o pagamento. Para recusar: `__kurioMock.settleOrder(orderId, 'rejected')`, com `orderId` de `listOrders()`.                                                                                                                                       |

Nota: a confirmação só aparece com o status vindo da simulação (`confirmed` ou `rejected`).

## Estrutura de pastas

```text
src/app         providers e configuração da aplicação
src/routes      rotas por arquivo (TanStack Router)
src/features    funcionalidades por domínio (catálogo, carrinho, cotação, pedido...)
src/ui          componentes compartilhados e shell
src/http        cliente HTTP (Axios): todo REST passa por src/http/client.ts
src/realtime    cliente Socket.IO e reconciliador de eventos
src/contracts   tipos dos contratos REST/eventos e utilitário decimal
src/mocks       MSW: banco, handlers REST/WS, cenários, painel e fixtures
tests/e2e       testes Playwright
tools           script do Lighthouse
lighthouse      configuração e relatórios
```

Os mocks ficam na camada de rede (MSW) em `src/mocks`, nunca em componentes ou hooks.

## Limitações

- O estado do mock é por aba: eventos não cruzam abas. Use uma aba só.
- O `setOffline` do Playwright não afeta respostas do MSW; offline é simulado pelo cenário (S-03) e por `dropRealtime`.
- Navegação privada de alguns navegadores bloqueia o Service Worker, e sem ele os mocks não iniciam.
- As baselines visuais dependem do sistema operacional (seguem o `snapshotPathTemplate` do Playwright (`tests/e2e/__screenshots__/<plataforma>/<projeto>/`)). Em outra plataforma, gere as suas com `npm run test:e2e:update` antes de rodar `npm run test:e2e`.
- O painel de cenários é ferramenta de demonstração, não faz parte do produto.
