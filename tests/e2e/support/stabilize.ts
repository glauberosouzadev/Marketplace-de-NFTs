import type { Page } from '@playwright/test'

const FIXED_TIME = new Date('2026-06-15T12:00:00.000Z')

/** Fixa `Date` antes de qualquer script da página. */
export async function fixClock(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_TIME)
}

/** Espera fontes e imagens (inclui `loading="lazy"` forçado a carregar) antes da captura. */
export async function settleVisuals(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    const images = Array.from(document.images)
    images.forEach((img) => {
      img.loading = 'eager'
    })
    await Promise.all(
      images.map((img) =>
        img.complete && img.naturalWidth > 0 ? Promise.resolve() : img.decode().catch(() => undefined),
      ),
    )
  })
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0))
}
