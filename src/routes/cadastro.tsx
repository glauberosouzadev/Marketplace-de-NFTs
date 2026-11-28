import { createFileRoute, type SearchSchemaInput } from '@tanstack/react-router'
import { authSearchSchema, type AuthSearch } from '@/contracts'
import { CatalogPage } from '@/features/catalog/catalog-page'
import { AuthShell } from '@/features/session/components/auth-shell'
import { usePageMeta } from '@/lib/use-page-meta'

function CadastroRoute() {
  usePageMeta(
    'Criar conta',
    'Crie sua conta no Kurio para comprar, favoritar e acompanhar pedidos de NFTs.',
  )
  return <AuthShell mode="register" background={<CatalogPage />} />
}

export const Route = createFileRoute('/cadastro')({
  validateSearch: (search: Partial<AuthSearch> & SearchSchemaInput): AuthSearch =>
    authSearchSchema.parse(search),
  component: CadastroRoute,
})
