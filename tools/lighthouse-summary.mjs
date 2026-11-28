export function median(values) {
  if (values.length === 0) throw new Error('median: lista vazia')
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo']
const METRICS = {
  lcp: 'largest-contentful-paint',
  cls: 'cumulative-layout-shift',
  tbt: 'total-blocking-time',
}

/** Extrai categorias (0-100) e metricas de um relatorio JSON do Lighthouse. */
export function extractRun(report) {
  const scores = Object.fromEntries(
    CATEGORIES.map((id) => [id, Math.round((report.categories[id]?.score ?? 0) * 100)]),
  )
  const metrics = Object.fromEntries(
    Object.entries(METRICS).map(([key, id]) => [key, report.audits[id]?.numericValue ?? 0]),
  )
  return { scores, ...metrics }
}

/** Mediana por categoria e metrica; `targets` marca atendimento por categoria. */
export function summarizeRuns(runs, targets) {
  const scores = Object.fromEntries(
    CATEGORIES.map((id) => [id, median(runs.map((run) => run.scores[id]))]),
  )
  const pass = Object.fromEntries(CATEGORIES.map((id) => [id, scores[id] >= targets[id]]))
  return {
    runs: runs.length,
    scores,
    pass,
    lcp: median(runs.map((run) => run.lcp)),
    cls: median(runs.map((run) => run.cls)),
    tbt: median(runs.map((run) => run.tbt)),
  }
}

export function formatMarkdown({ date, versions, environment, targets, rows }) {
  const head = '| Pagina | Perfil | Perf | A11y | BP | SEO | LCP (ms) | CLS | TBT (ms) |'
  const sep = '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  const mark = (value, ok) => `${value}${ok ? '' : ' (abaixo da meta)'}`
  const lines = rows.map((row) => {
    const { scores, pass } = row.summary
    const cells = CATEGORIES.map((id) => mark(scores[id], pass[id]))
    const { lcp, cls, tbt } = row.summary
    return `| ${row.page} | ${row.profile} | ${cells.join(' | ')} | ${Math.round(lcp)} | ${cls.toFixed(3)} | ${Math.round(tbt)} |`
  })
  return [
    '# Lighthouse - resumo (mediana)',
    '',
    `Data: ${date}`,
    `Metas: Perf >= ${targets.performance}, A11y >= ${targets.accessibility}, BP >= ${targets['best-practices']}, SEO >= ${targets.seo}`,
    '',
    head,
    sep,
    ...lines,
    '',
    '## Versoes',
    ...Object.entries(versions).map(([name, value]) => `- ${name}: ${value}`),
    '',
    '## Ambiente',
    ...Object.entries(environment).map(([name, value]) => `- ${name}: ${value}`),
    '',
  ].join('\n')
}
