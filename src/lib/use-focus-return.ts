import { useRef } from 'react'

interface Opener {
  element: Element | null
  tag: string
  label: string | null
}

const capture = (): Opener => {
  const element = document.activeElement
  const usable = element && element !== document.body ? element : null
  return {
    element: usable,
    tag: usable?.tagName ?? '',
    label: usable?.getAttribute('aria-label') ?? null,
  }
}

/** A rota do modal remonta o fundo: o gatilho original sai do DOM, então busca o equivalente pelo rótulo. */
function resolve({ element, tag, label }: Opener): HTMLElement | null {
  if (element instanceof HTMLElement && element.isConnected) return element
  if (!label) return null
  const twin = Array.from(document.querySelectorAll(tag)).find(
    (candidate) => candidate.getAttribute('aria-label') === label,
  )
  return twin instanceof HTMLElement ? twin : null
}

/**
 * Rotas abrem o modal sem `DialogTrigger`: guarda quem tinha o foco na montagem e o devolve ao
 * fechar (SDD-12). `onCloseAutoFocus` vai direto no `DialogContent`. Sem `preventScroll`, o foco
 * devolvido rola a página até o gatilho.
 */
export function useFocusReturn(): (event: Event) => void {
  const opener = useRef<Opener | null>(null)
  opener.current ??= capture()
  return (event) => {
    const target = opener.current && resolve(opener.current)
    if (target) {
      event.preventDefault()
      target.focus({ preventScroll: true })
    }
  }
}

/**
 * Para `Dialog`/`Sheet` com gatilho: o `onCloseAutoFocus` padrão do Radix chama `focus()` sem
 * `preventScroll` e rola a página até o gatilho. Captura o foco ao abrir e o devolve sem rolar.
 */
export function useTriggerFocusReturn(): {
  onOpenAutoFocus: () => void
  onCloseAutoFocus: (event: Event) => void
} {
  const opener = useRef<Opener | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = capture()
    },
    onCloseAutoFocus: (event) => {
      // Clique de mouse no Safari não foca o botão: sem gatilho focado, não há foco a devolver.
      event.preventDefault()
      const target = opener.current && resolve(opener.current)
      target?.focus({ preventScroll: true })
    },
  }
}
