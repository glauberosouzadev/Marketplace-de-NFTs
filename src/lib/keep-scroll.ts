import { useLayoutEffect } from 'react'
import type { AnyRouter } from '@tanstack/react-router'

interface ScrollPosition {
  x: number
  y: number
}

let pending: ScrollPosition | null = null
let release: (() => void) | null = null

/**
 * Fechar o modal de rota remonta o Início atrás dele e o navegador zera o scroll mesmo com
 * `resetScroll: false`. Guarda a posição antes de navegar; `useRestoreScroll` (no Início)
 * a consome na montagem e o valor é descartado quando a navegação termina de renderizar.
 */
export function keepScroll(router: AnyRouter, go: () => Promise<unknown>): Promise<unknown> {
  release?.()
  pending = { x: window.scrollX, y: window.scrollY }
  const off = router.subscribe('onRendered', () => release?.())
  release = () => {
    off()
    pending = null
    release = null
  }
  const from = router.state.location.href
  return go().then(
    (result) => {
      // Mesmo href: não haverá render novo, então o valor não pode ficar preso para o próximo.
      if (router.state.location.href === from) release?.()
      return result
    },
    (error: unknown) => {
      release?.()
      throw error
    },
  )
}

export function useRestoreScroll(): void {
  useLayoutEffect(() => {
    if (!pending) return
    window.scrollTo(pending.x, pending.y)
    pending = null
  }, [])
}
