import { Tabs, TabsList, TabsTrigger } from '@/ui/tabs'
import { useCatalogSearch } from '../use-catalog-search'

const TABS = [
  { value: 'all', label: 'Todos os NFTs' },
  { value: 'new', label: 'Novos lançamentos' },
  { value: 'trending', label: 'Em alta' },
] as const

export function CatalogTabs() {
  const { search, update } = useCatalogSearch()
  return (
    <Tabs value={search.tab} onValueChange={(tab) => update({ tab: tab as typeof search.tab })}>
      <TabsList
        aria-label="Filtrar NFTs"
        className="max-w-full gap-3 overflow-x-auto max-lg:gap-2 lg:gap-4"
      >
        {TABS.map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
            // Não há TabsContent: sem painel, o aria-controls padrão apontaria para um id inexistente.
            aria-controls={undefined}
            className="px-0.5 text-xs lg:px-1 lg:text-sm"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
