import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MockControl } from '../control'
import { SCENARIOS } from '../scenarios/definitions'
import { changeFirstCartItemPrice, isPanelEnabled, soldOutFirstCartItem } from './actions'
import { ScenarioPanel } from './scenario-panel'

function fakeControl(withItem = true): MockControl {
  const items = withItem ? [{ nftId: 'n1', editionId: 'e1' }] : []
  return {
    setScenario: vi.fn(),
    reset: vi.fn(),
    soldOut: vi.fn(),
    updateNft: vi.fn(),
    listCarts: () => [{ items }],
  } as unknown as MockControl
}

describe('ScenarioPanel', () => {
  it('fica colapsado por padrão, com aria-expanded e cenário ativo', () => {
    const html = renderToStaticMarkup(
      <ScenarioPanel control={fakeControl()} initialScenario="S-03" />,
    )
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('Cenários: S-03')
    expect(html).not.toContain('<select')
  })

  it('lista todos os cenários e o botao Resetar quando aberto', () => {
    const html = renderToStaticMarkup(
      <ScenarioPanel control={fakeControl()} initialOpen initialScenario="default" />,
    )
    for (const s of SCENARIOS) expect(html).toContain(`value="${s.id}"`)
    expect(html).toContain('Resetar')
  })
})

describe('ações do painel', () => {
  it('oculta com ?panel=0', () => {
    expect(isPanelEnabled('?panel=0')).toBe(false)
    expect(isPanelEnabled('', true)).toBe(true)
    expect(isPanelEnabled('', false)).toBe(false)
    expect(isPanelEnabled('?panel=1', false)).toBe(true)
    expect(isPanelEnabled('?panel=0', true)).toBe(false)
  })

  it('esgota e altera preço do primeiro item via controle', () => {
    const control = fakeControl()
    expect(soldOutFirstCartItem(control)).toBe(true)
    expect(control.soldOut).toHaveBeenCalledWith('n1', 'e1')
    expect(changeFirstCartItemPrice(control, '1.5')).toBe(true)
    expect(control.updateNft).toHaveBeenCalledWith({ nftId: 'n1', editionId: 'e1', price: '1.5' })
  })

  it('não dispara sem item ou com preço inválido', () => {
    expect(soldOutFirstCartItem(fakeControl(false))).toBe(false)
    expect(changeFirstCartItemPrice(fakeControl(), 'abc')).toBe(false)
  })
})
