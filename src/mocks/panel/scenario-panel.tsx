import { useState } from 'react'
import type { MockControl } from '../control'
import { getDb } from '../db/store'
import { SCENARIOS } from '../scenarios/definitions'
import { changeFirstCartItemPrice, firstCartTarget, soldOutFirstCartItem } from './actions'

const BUTTON =
  'rounded-[4px] border border-border bg-secondary px-2 py-1 text-left text-secondary-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

interface ScenarioPanelProps {
  control: MockControl
  initialOpen?: boolean
  initialScenario?: string
}

export function ScenarioPanel({
  control,
  initialOpen = false,
  initialScenario,
}: ScenarioPanelProps) {
  const [open, setOpen] = useState(initialOpen)
  const [scenario, setScenario] = useState(initialScenario ?? getDb().meta.scenario)
  const [price, setPrice] = useState('')
  const [notice, setNotice] = useState('')

  const choose = (id: string): void => {
    control.setScenario(id)
    setScenario(id)
    setNotice(`Cenário ativo: ${id}`)
  }
  const report = (done: boolean, message: string, failure: string): void =>
    setNotice(done ? message : failure)
  const priceFailure = (): string =>
    firstCartTarget(control) ? 'Preço inválido.' : 'Carrinho vazio.'

  return (
    <aside
      aria-label="Painel de cenários (demonstração)"
      className="text-foreground fixed bottom-24 left-2 z-50 text-xs md:bottom-2"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="scenario-panel-body"
        onClick={() => setOpen((v) => !v)}
        className={BUTTON}
      >
        Cenários: {scenario}
      </button>
      <div role="status" aria-live="polite" className="sr-only">
        {notice}
      </div>
      {open && (
        <div
          id="scenario-panel-body"
          className="border-border bg-card mt-1 flex w-64 flex-col gap-2 rounded-[4px] border p-2"
        >
          <label className="flex flex-col gap-1">
            Cenário
            <select
              value={scenario}
              onChange={(e) => choose(e.target.value)}
              className="border-input bg-background rounded-[4px] border px-1 py-1"
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} - {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={BUTTON} onClick={() => control.reset()}>
            Resetar
          </button>
          <button type="button" className={BUTTON} onClick={() => control.dropRealtime()}>
            Derrubar tempo real
          </button>
          <button type="button" className={BUTTON} onClick={() => control.restoreRealtime()}>
            Restaurar tempo real
          </button>
          <button type="button" className={BUTTON} onClick={() => control.replayLastEvent()}>
            Reenviar último evento
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() =>
              report(
                soldOutFirstCartItem(control),
                'Primeiro item do carrinho esgotado.',
                'Carrinho vazio.',
              )
            }
          >
            Esgotar 1o item do carrinho
          </button>
          <div className="flex items-end gap-1">
            <label className="flex flex-1 flex-col gap-1">
              Novo preço (ETH)
              <input
                value={price}
                inputMode="decimal"
                onChange={(e) => setPrice(e.target.value)}
                className="border-input bg-background rounded-[4px] border px-1 py-1"
              />
            </label>
            <button
              type="button"
              className={BUTTON}
              onClick={() =>
                report(
                  changeFirstCartItemPrice(control, price),
                  'Preço do primeiro item alterado.',
                  priceFailure(),
                )
              }
            >
              Alterar
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
