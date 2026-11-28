import { createFileRoute } from '@tanstack/react-router'
import { CartPage } from '@/features/cart/components/cart-page'
import { usePageMeta } from '@/lib/use-page-meta'

function CarrinhoRoute() {
  usePageMeta('Carrinho', 'Revise os NFTs do seu carrinho e siga para o pagamento no Kurio.')
  return <CartPage />
}

export const Route = createFileRoute('/carrinho')({ component: CarrinhoRoute })
