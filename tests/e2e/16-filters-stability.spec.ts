import { expect, test, type Page } from '@playwright/test'
import { gotoApp } from './support'

const isDesktop = (page: Page): boolean => (page.viewportSize()?.width ?? 0) >= 1024
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const catalog = (page: Page) => page.getByRole('region', { name: 'Catálogo de NFTs' })
const TOLERANCE = 2

test.describe('@main filtros estáveis durante a atualização das facets', () => {
  test('mobile: marcar checkbox em "Rede" mantém o scrollTop do drawer e o scrollY da página', async ({
    page,
  }) => {
    test.skip(isDesktop(page), 'o drawer só existe abaixo de 1024')
    await gotoApp(page, '/')
    await expect(catalog(page).getByRole('link').first()).toBeVisible()
    const pageY = await scrollY(page)

    await page.getByRole('button', { name: 'Filtros' }).click()
    const drawer = page.getByRole('dialog', { name: 'Filtros' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByLabel('Carregando filtros')).toHaveCount(0)

    const network = drawer.getByRole('group', { name: 'Rede' })
    await network.scrollIntoViewIfNeeded()
    await drawer.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    const before = await drawer.evaluate((el) => Math.round(el.scrollTop))
    expect(before).toBeGreaterThan(0)
    await expect(network).toBeInViewport()

    await network.getByRole('checkbox').first().click()
    await expect(network.getByRole('checkbox').first()).toBeChecked()

    await expect(drawer.getByLabel('Carregando filtros')).toHaveCount(0)
    await expect(drawer.locator('[aria-busy="true"]')).toHaveCount(0)
    const after = await drawer.evaluate((el) => Math.round(el.scrollTop))
    expect(Math.abs(after - before)).toBeLessThanOrEqual(TOLERANCE)
    expect(Math.abs((await scrollY(page)) - pageY)).toBeLessThanOrEqual(TOLERANCE)
  })

  test('desktop: marcar checkbox da sidebar não faz o painel piscar', async ({ page }) => {
    test.skip(!isDesktop(page), 'a sidebar reativa é desktop')
    await gotoApp(page, '/')
    const sidebar = page.getByRole('complementary', { name: 'Filtros' })
    const boxes = sidebar.getByRole('checkbox')
    await expect(boxes.first()).toBeVisible()
    const count = await boxes.count()

    await page.evaluate(() => {
      const w = window as unknown as { __flicker: number }
      w.__flicker = 0
      const root = document.querySelector('aside[aria-label="Filtros"]')!
      const check = () => {
        if (
          root.querySelector('[aria-label="Carregando filtros"]') ||
          !root.querySelector('[role="checkbox"]')
        )
          w.__flicker++
      }
      new MutationObserver(check).observe(root, { childList: true, subtree: true })
    })

    const listed = page.waitForResponse(
      (res) => new URL(res.url()).pathname.endsWith('/nfts') && res.url().includes('collection'),
    )
    await boxes.first().click()
    await listed
    await expect.poll(() => new URL(page.url()).searchParams.has('collection')).toBe(true)
    await expect(boxes.first()).toBeChecked()
    await expect(boxes).toHaveCount(count)
    await expect(sidebar.getByLabel('Carregando filtros')).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { __flicker: number }).__flicker)).toBe(
      0,
    )
  })
})

test.describe('@main "Limpar filtros" só com filtros ativos', () => {
  test('S-01 sem filtros: mostra a mensagem e não oferece "Limpar filtros"', async ({ page }) => {
    await gotoApp(page, '/', { scenario: 'S-01' })
    await expect(page.getByText('Não há itens disponíveis no momento.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Limpar filtros' })).toHaveCount(0)
  })

  test('S-01 com busca ativa: oferece "Limpar filtros" e ele limpa a busca', async ({ page }) => {
    await gotoApp(page, '/?q=zzz', { scenario: 'S-01' })
    const clear = page.getByRole('button', { name: 'Limpar filtros' })
    await expect(clear).toBeVisible()
    await clear.click()
    await expect.poll(() => new URL(page.url()).searchParams.has('q')).toBe(false)
    await expect(clear).toHaveCount(0)
    await expect(page.getByText('Não há itens disponíveis no momento.')).toBeVisible()
  })
})
