# Lighthouse - resumo (mediana)

Data: 2026-11-28
Metas: Perf >= 90, A11y >= 95, BP >= 95, SEO >= 90

| Pagina | Perfil | Perf | A11y | BP | SEO | LCP (ms) | CLS | TBT (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| inicio | mobile | 85 (abaixo da meta) | 100 | 100 | 100 | 4380 | 0.016 | 44 |
| inicio | desktop | 99 | 100 | 100 | 100 | 998 | 0.000 | 0 |
| detalhe | mobile | 88 (abaixo da meta) | 100 | 100 | 100 | 3981 | 0.000 | 3 |
| detalhe | desktop | 99 | 100 | 100 | 100 | 904 | 0.000 | 0 |

## Versoes
- Lighthouse: 13.6.0
- Chromium: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36
- Node: v22.22.3
- SO: darwin 25.3.0

## Ambiente
- CPU: Apple M2 Pro x10
- Memoria: 16 GB
- Rede/throttling: padrao do Lighthouse (simulate; mobile 4x CPU, 4G lento; desktop preset)
- URL: http://localhost:4173
- npm: 10.9.8
