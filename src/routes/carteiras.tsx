import { createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { walletsSearchSchema } from '@/contracts/search'
import { WalletsPage } from '@/features/wallets/components/wallets-page'
import { usePageMeta } from '@/lib/use-page-meta'
import { requireSession } from '@/features/session/guard'

function CarteirasRoute() {
  const { user } = Route.useRouteContext()
  usePageMeta('Carteiras', 'Gerencie as carteiras conectadas à sua conta Kurio.')
  const { redirect } = Route.useSearch()
  return <WalletsPage uid={user.id} returnTo={redirect === '/' ? undefined : redirect} />
}

export const Route = createFileRoute('/carteiras')({
  validateSearch: walletsSearchSchema,
  // O `redirect` padrão (`/`) não aparece na URL.
  search: { middlewares: [stripSearchParams({ redirect: '/' })] },
  beforeLoad: ({ context, location }) => requireSession(context, location),
  component: CarteirasRoute,
})
