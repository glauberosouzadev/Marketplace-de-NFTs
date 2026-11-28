import { describe, expect, it } from 'vitest'
// @ts-expect-error modulo ESM sem tipos
import { extractRun, formatMarkdown, median, summarizeRuns } from './lighthouse-summary.mjs'

const targets = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 90 }
const run = (perf: number, lcp: number) => ({
  scores: { performance: perf, accessibility: 100, 'best-practices': 100, seo: 100 },
  lcp,
  cls: 0.01,
  tbt: 10,
})

describe('median', () => {
  it('usa o valor central em quantidade impar', () => {
    expect(median([90, 10, 50])).toBe(50)
  })
  it('usa a media dos centrais em quantidade par', () => {
    expect(median([10, 40, 20, 30])).toBe(25)
  })
  it('rejeita lista vazia', () => {
    expect(() => median([])).toThrow()
  })
})

describe('resumo', () => {
  it('calcula medianas e atendimento das metas', () => {
    const summary = summarizeRuns([run(80, 3000), run(95, 1000), run(92, 2000)], targets)
    expect(summary.scores.performance).toBe(92)
    expect(summary.lcp).toBe(2000)
    expect(summary.pass.performance).toBe(true)
  })
  it('extrai categorias e metricas do relatorio', () => {
    const report = {
      categories: { performance: { score: 0.934 }, accessibility: { score: 1 } },
      audits: { 'largest-contentful-paint': { numericValue: 1234 } },
    }
    const extracted = extractRun(report)
    expect(extracted.scores.performance).toBe(93)
    expect(extracted.lcp).toBe(1234)
  })
  it('formata markdown com versoes e marca metas nao atendidas', () => {
    const rows = [
      { page: 'inicio', profile: 'mobile', summary: summarizeRuns([run(70, 1)], targets) },
    ]
    const md = formatMarkdown({
      date: '2026-11-28',
      versions: { Lighthouse: '13' },
      environment: { Node: '22' },
      targets,
      rows,
    })
    expect(md).toContain('70 (abaixo da meta)')
    expect(md).toContain('- Lighthouse: 13')
  })
})
