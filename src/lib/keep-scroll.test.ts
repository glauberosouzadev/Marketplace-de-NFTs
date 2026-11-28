import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AnyRouter } from '@tanstack/react-router'
import { keepScroll } from './keep-scroll'

function fakeRouter(href: string) {
  const handlers = new Set<() => void>()
  const router = {
    state: { location: { href } },
    subscribe: vi.fn((_: string, fn: () => void) => {
      handlers.add(fn)
      return () => handlers.delete(fn)
    }),
  }
  return {
    router: router as unknown as AnyRouter,
    handlers,
    set: (h: string) => (router.state.location.href = h),
  }
}

describe('keepScroll', () => {
  beforeAll(() => {
    vi.stubGlobal('window', { scrollX: 0, scrollY: 0 })
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('mesmo href: libera a assinatura sem esperar render', async () => {
    const f = fakeRouter('/')
    await keepScroll(f.router, () => Promise.resolve())
    expect(f.handlers.size).toBe(0)
  })
  it('href novo: mantém até o render', async () => {
    const f = fakeRouter('/login')
    await keepScroll(f.router, async () => f.set('/'))
    expect(f.handlers.size).toBe(1)
    f.handlers.forEach((fn) => fn())
    expect(f.handlers.size).toBe(0)
  })
  it('erro: libera e propaga', async () => {
    const f = fakeRouter('/')
    await expect(keepScroll(f.router, () => Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect(f.handlers.size).toBe(0)
  })
})
