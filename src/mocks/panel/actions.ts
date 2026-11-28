import type { MockControl } from '../control'

// Decisão do usuário (ADR 0009): em produção o painel só monta com `?panel=1`.
export function isPanelEnabled(search: string, isDev: boolean = import.meta.env.DEV): boolean {
  const panel = new URLSearchParams(search).get('panel')
  if (panel === '0') return false
  return panel === '1' || isDev
}

export interface CartTarget {
  nftId: string
  editionId: string
}

export function firstCartTarget(control: MockControl): CartTarget | null {
  for (const cart of control.listCarts()) {
    const item = cart.items[0]
    if (item) return { nftId: item.nftId, editionId: item.editionId }
  }
  return null
}

export function soldOutFirstCartItem(control: MockControl): boolean {
  const target = firstCartTarget(control)
  if (!target) return false
  control.soldOut(target.nftId, target.editionId)
  return true
}

export function changeFirstCartItemPrice(control: MockControl, price: string): boolean {
  const target = firstCartTarget(control)
  if (!target || !/^\d+(\.\d+)?$/.test(price)) return false
  control.updateNft({ ...target, price })
  return true
}
