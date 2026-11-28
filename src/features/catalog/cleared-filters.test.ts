import { describe, expect, it } from 'vitest'
import { catalogSearchSchema } from '@/contracts'
import { hasActiveFilters } from './cleared-filters'

const base = catalogSearchSchema.parse({})

describe('hasActiveFilters', () => {
  it('padrão não tem filtros ativos', () => expect(hasActiveFilters(base)).toBe(false))
  it('ordenação e página não contam', () =>
    expect(hasActiveFilters({ ...base, sort: 'price_asc', page: 3 })).toBe(false))
  it('aba padrão não conta; aba não padrão conta', () => {
    expect(hasActiveFilters({ ...base, tab: 'all' })).toBe(false)
    expect(hasActiveFilters({ ...base, tab: 'new' })).toBe(true)
  })
  it.each([
    { q: 'ape' },
    { collection: ['x'] },
    { network: ['solana' as const] },
    { priceMin: '1' },
    { priceMax: '2' },
    { tab: 'new' as const },
  ])('detecta %o', (patch) => expect(hasActiveFilters({ ...base, ...patch })).toBe(true))
})
