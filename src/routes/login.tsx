import { createFileRoute, type SearchSchemaInput } from '@tanstack/react-router'
import { authSearchSchema, type AuthSearch } from '@/contracts'
import { CatalogPage } from '@/features/catalog/catalog-page'
import { AuthShell } from '@/features/session/components/auth-shell'
import { usePageMeta } from '@/lib/use-page-meta'

function LoginRoute() {
  usePageMeta(
    'Entrar',
    'Entre na sua conta Kurio para comprar, favoritar e acompanhar pedidos de NFTs.',
  )
  return <AuthShell mode="login" background={<CatalogPage />} />
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Partial<AuthSearch> & SearchSchemaInput): AuthSearch =>
    authSearchSchema.parse(search),
  component: LoginRoute,
})
