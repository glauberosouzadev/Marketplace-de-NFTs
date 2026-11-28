import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router'
import { catalogSearchSchema, patchSearch, type CatalogSearch } from '@/contracts'

/** Estado de busca sempre lido da URL, em qualquer rota; toda alteração passa por patchSearch. */
export function useCatalogSearch() {
  const raw = useSearch({ strict: false })
  const navigate = useNavigate()
  const onHome = useRouterState({ select: (state) => state.location.pathname === '/' })
  const search = catalogSearchSchema.parse(raw)
  const update = (patch: Partial<CatalogSearch>, options?: { replace?: boolean }) =>
    void navigate({
      to: '/',
      // Lê a URL no disparo: um filtro alterado enquanto o debounce corria não é sobrescrito.
      search: (prev: unknown) => patchSearch(catalogSearchSchema.parse(prev), patch),
      replace: options?.replace ?? false,
      // Só filtro/aba/ordem/busca no próprio Início preserva o scroll; vindo de outra rota, abre no topo.
      resetScroll: !onHome,
    })
  return { search, update }
}
