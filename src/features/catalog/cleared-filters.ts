import type { CatalogSearch } from '@/contracts'

export const CLEARED: Partial<CatalogSearch> = {
  q: '',
  collection: [],
  network: [],
  priceMin: undefined,
  priceMax: undefined,
  tab: 'all',
  sort: 'recent',
  page: 1,
}

const FILTER_KEYS = ['q', 'collection', 'network', 'priceMin', 'priceMax', 'tab'] as const

/** Há algo que "Limpar filtros" alteraria (ordenação e página não contam como filtro). */
export function hasActiveFilters(search: CatalogSearch): boolean {
  return FILTER_KEYS.some((key) => JSON.stringify(search[key]) !== JSON.stringify(CLEARED[key]))
}
