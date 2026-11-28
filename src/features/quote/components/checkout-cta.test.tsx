import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  EMPTY_CART_REASON,
  QUOTE_PENDING_REASON,
  QUOTE_UNAVAILABLE_REASON,
  checkoutBlockReason,
} from '../presentation'
import { CheckoutCta } from './checkout-cta'

vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: vi.fn() }) }))
vi.mock('@/features/session/queries', () => ({
  useSession: () => ({ isPending: false, data: undefined }),
}))

function describedText(html: string): { id: string; text: string } {
  const id = /aria-describedby="([^"]+)"/.exec(html)?.[1] ?? ''
  const text = new RegExp(`<p id="${id}" hidden="">([^<]*)</p>`).exec(html)?.[1] ?? ''
  return { id, text }
}

describe('checkoutBlockReason', () => {
  it.each([
    [{ empty: true, pending: false, hasQuote: true }, EMPTY_CART_REASON],
    [{ empty: false, pending: true, hasQuote: false }, QUOTE_PENDING_REASON],
    [{ empty: false, pending: false, hasQuote: false }, QUOTE_UNAVAILABLE_REASON],
    [{ empty: false, pending: false, hasQuote: true }, undefined],
  ])('%o', (state, expected) => expect(checkoutBlockReason(state)).toBe(expected))
})

describe('CheckoutCta', () => {
  it.each([EMPTY_CART_REASON, QUOTE_UNAVAILABLE_REASON])(
    'liga o botão desabilitado ao motivo: %s',
    (reason) => {
      const html = renderToStaticMarkup(<CheckoutCta disabled reason={reason} />)
      expect(html).toContain('disabled')
      expect(describedText(html).text).toBe(reason)
    },
  )

  it('prefere os avisos da cotação quando bloqueada por eles', () => {
    const html = renderToStaticMarkup(<CheckoutCta disabled describedBy="issues" />)
    expect(html).toContain('aria-describedby="issues"')
  })
})
