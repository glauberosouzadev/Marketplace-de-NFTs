import { createFileRoute } from '@tanstack/react-router'
import { ProfilePage } from '@/features/profile/components/profile-page'
import { usePageMeta } from '@/lib/use-page-meta'
import { requireSession } from '@/features/session/guard'

function PerfilRoute() {
  const { user } = Route.useRouteContext()
  usePageMeta('Perfil', 'Edite seu perfil, avatar e senha na sua conta Kurio.')
  return <ProfilePage uid={user.id} />
}

export const Route = createFileRoute('/perfil')({
  beforeLoad: ({ context, location }) => requireSession(context, location),
  component: PerfilRoute,
})
