import { useCatalogSearch } from '../use-catalog-search'
import { FiltersPanel } from './filters-panel'

export function FiltersSidebar() {
  const { search, update } = useCatalogSearch()
  return (
    <aside
      aria-label="Filtros"
      className="bg-card hidden w-[310px] shrink-0 self-start p-5 lg:block"
    >
      <FiltersPanel context={search} values={search} onChange={update} />
    </aside>
  )
}
