import { expect, test, type Locator, type Page } from '@playwright/test'
import { gotoApp } from './support'
import { listOrders, readyToConfirm } from './support/checkout'

const DESKTOP_MIN_WIDTH = 1024
const isDesktop = (page: Page): boolean => (page.viewportSize()?.width ?? 0) >= DESKTOP_MIN_WIDTH

const catalog = (page: Page) => page.getByRole('region', { name: 'Catálogo de NFTs' })
const cardNames = (page: Page) => catalog(page).getByRole('link').locator('h2')
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const search = (page: Page): URLSearchParams => new URL(page.url()).searchParams
const catalogTop = async (page: Page) => Math.round((await catalog(page).boundingBox())?.y ?? NaN)

async function loadCatalog(page: Page, path = '/'): Promise<void> {
  await gotoApp(page, path)
  await expect(cardNames(page).first()).toBeVisible()
}

/** Rola até deixar `target` visível e devolve o scrollY resultante (sempre > 0; alvos no topo da página rolam só o mínimo). */
async function scrollNear(page: Page, target: Locator): Promise<number> {
  await target.evaluate((el) =>
    window.scrollTo(0, Math.max(el.getBoundingClientRect().top + window.scrollY - 40, 40)),
  )
  await expect(target).toBeInViewport()
  const y = await scrollY(page)
  expect(y).toBeGreaterThan(0)
  return y
}

const drawerFilters = (page: Page) => page.getByRole('dialog', { name: 'Filtros' })
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Filtros' })

test.describe('@main @responsive scroll preservado nos controles do catálogo', () => {
  test('filtro de coleção não altera scrollY (sidebar no desktop, drawer + Aplicar no mobile)', async ({
    page,
  }) => {
    await loadCatalog(page)
    if (isDesktop(page)) {
      const box = sidebar(page).getByRole('checkbox').first()
      await expect(box).toBeVisible()
      const y = await scrollNear(page, box)
      const listed = page.waitForResponse(
        (res) => new URL(res.url()).pathname.endsWith('/nfts') && res.url().includes('collection'),
      )
      await box.click()
      await listed
      await expect.poll(() => search(page).has('collection')).toBe(true)
      expect(await scrollY(page)).toBe(y)
    } else {
      const trigger = page.getByRole('button', { name: 'Filtros' })
      await scrollNear(page, trigger)
      await trigger.click()
      await expect(drawerFilters(page)).toBeVisible()
      const y = await scrollY(page)
      await expect(drawerFilters(page).getByLabel('Carregando filtros')).toHaveCount(0)
      await drawerFilters(page).getByRole('checkbox').first().click()
      await expect(drawerFilters(page).getByLabel('Carregando filtros')).toHaveCount(0)
      await page.getByRole('button', { name: 'Aplicar filtros' }).click()
      await expect(drawerFilters(page)).toHaveCount(0)
      await expect.poll(() => search(page).has('collection')).toBe(true)
      await expect(trigger).toBeFocused()
      expect(await scrollY(page)).toBe(y)
    }
  })

  test('aba e ordenação não alteram scrollY', async ({ page }) => {
    await loadCatalog(page)
    const tab = page.getByRole('tab', { name: 'Em alta' })
    const y = await scrollNear(page, tab)

    await tab.click()
    await expect.poll(() => search(page).get('tab')).toBe('trending')
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(await scrollY(page)).toBe(y)

    const sort = page.getByRole('combobox', { name: 'Ordenar por:' })
    const y2 = await scrollNear(page, sort)
    await sort.click()
    await page.getByRole('option', { name: 'Preço crescente' }).click()
    await expect.poll(() => search(page).get('sort')).not.toBeNull()
    expect(await scrollY(page)).toBe(y2)
  })

  test('paginação sobe ao topo do catálogo', async ({ page }) => {
    await loadCatalog(page)
    const next = page.getByRole('button', { name: 'Página 2' })
    await next.scrollIntoViewIfNeeded()
    expect(await scrollY(page)).toBeGreaterThan(0)

    await next.click()
    await expect.poll(() => search(page).get('page')).toBe('2')
    await expect.poll(() => catalogTop(page)).toBeLessThanOrEqual(2)
    expect(await catalogTop(page)).toBeGreaterThanOrEqual(-2)
    await expect(catalog(page)).toBeFocused()
  })
})

test.describe('@main @responsive drawer de filtros', () => {
  for (const how of ['Esc', 'Fechar', 'Aplicar filtros'] as const) {
    test(`fechar por ${how} não rola a página`, async ({ page }) => {
      test.skip(isDesktop(page), 'o drawer só existe abaixo de 1024')
      await loadCatalog(page)
      const trigger = page.getByRole('button', { name: 'Filtros' })
      await scrollNear(page, trigger)
      await trigger.click()
      await expect(drawerFilters(page)).toBeVisible()
      const y = await scrollY(page)

      if (how === 'Esc') await page.keyboard.press('Escape')
      else await page.getByRole('button', { name: how, exact: true }).click()

      await expect(drawerFilters(page)).toHaveCount(0)
      await expect(trigger).toBeFocused()
      expect(await scrollY(page)).toBe(y)
    })
  }
})

test.describe('@main "Mercado" no cabeçalho', () => {
  const market = (page: Page) =>
    page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Mercado' })
  const home = (page: Page) =>
    page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' })

  test('a partir de /carrinho leva a /#catalogo, rola até a seção e foca; só Mercado fica ativo', async ({
    page,
  }) => {
    test.skip(!isDesktop(page), 'o cabeçalho com navegação é desktop')
    await gotoApp(page, '/carrinho')
    await market(page).click()

    await expect(cardNames(page).first()).toBeVisible()
    await expect.poll(() => new URL(page.url()).hash).toBe('#catalogo')
    await expect.poll(() => catalogTop(page)).toBeLessThanOrEqual(2)
    expect(await catalogTop(page)).toBeGreaterThanOrEqual(-2)
    await expect(catalog(page)).toBeFocused()
    await expect(market(page)).toHaveAttribute('aria-current', 'page')
    await expect(home(page)).not.toHaveAttribute('aria-current', 'page')
  })

  test('a partir do Início rola até a seção; Início volta a ser o ativo ao sair do hash', async ({
    page,
  }) => {
    test.skip(!isDesktop(page), 'o cabeçalho com navegação é desktop')
    await loadCatalog(page)
    expect(await catalogTop(page)).toBeGreaterThan(2)

    await market(page).click()
    await expect.poll(() => new URL(page.url()).hash).toBe('#catalogo')
    await expect.poll(() => catalogTop(page)).toBeLessThanOrEqual(2)
    expect(await catalogTop(page)).toBeGreaterThanOrEqual(-2)
    await expect(market(page)).toHaveAttribute('aria-current', 'page')
    await expect(home(page)).not.toHaveAttribute('aria-current', 'page')
  })
})

test.describe('@main scroll preservado ao fechar modais de rota (desktop)', () => {
  const SCROLL = 300
  const TOLERANCE = 2
  const loginDialog = (page: Page) => page.getByRole('dialog', { name: 'Entrar' })

  async function scrollHome(page: Page): Promise<number> {
    await loadCatalog(page)
    await page.evaluate((y) => window.scrollTo(0, y), SCROLL)
    await expect.poll(() => scrollY(page)).toBe(SCROLL)
    return SCROLL
  }
  const expectRestored = async (page: Page, y: number) =>
    expect.poll(() => scrollY(page).then((now) => Math.abs(now - y))).toBeLessThanOrEqual(TOLERANCE)

  const openers = {
    'Entrar do cabeçalho': async (page: Page) => {
      // Ativado por DOM porque o cabeçalho não é fixo: o usuário real precisa estar no topo para clicá-lo.
      await page
        .getByRole('banner')
        .getByRole('link', { name: 'Entrar' })
        .evaluate((a) => (a as HTMLElement).click())
    },
    'favoritar sem sessão': async (page: Page) => {
      await page
        .getByRole('button', { name: /^Favoritar .+/ })
        .first()
        .click()
    },
  }
  const closers = {
    Esc: (page: Page) => page.keyboard.press('Escape'),
    '×': (page: Page) =>
      loginDialog(page)
        .getByRole('button', { name: /Close|Fechar/i })
        .click(),
  }

  for (const [openName, open] of Object.entries(openers)) {
    for (const [closeName, close] of Object.entries(closers)) {
      test(`${openName}, fechar com ${closeName} restaura o scroll`, async ({ page }) => {
        test.skip(!isDesktop(page), 'modal de rota só no desktop')
        const y = await scrollHome(page)
        await open(page)
        await expect(loginDialog(page)).toBeVisible()
        await expectRestored(page, y)

        await close(page)
        await expect(loginDialog(page)).toHaveCount(0)
        await expect(page).not.toHaveURL(/\/login/)
        await expectRestored(page, y)
      })
    }
  }

  test('alternar entre Entrar e Criar conta não move o scroll', async ({ page }) => {
    test.skip(!isDesktop(page), 'modal de rota só no desktop')
    const y = await scrollHome(page)
    await openers['Entrar do cabeçalho'](page)
    const tabs = page.getByRole('navigation', { name: 'Entrar ou criar conta' })
    await tabs.getByRole('link', { name: 'Criar conta' }).click()
    await expect(page).toHaveURL(/\/cadastro/)
    await expectRestored(page, y)
    await tabs.getByRole('link', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/login/)
    await expectRestored(page, y)
  })

  test('mobile: abrir o login (página cheia) por favoritar vai ao topo', async ({ page }) => {
    test.skip(isDesktop(page), 'rota de página cheia só no mobile')
    await scrollHome(page)
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect.poll(() => scrollY(page)).toBeGreaterThan(300)
    await page
      .getByRole('button', { name: /^Favoritar .+/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => scrollY(page)).toBe(0)
  })

  test('desktop com scroll alto: favoritar sem sessão e fechar restaura o scroll', async ({
    page,
  }) => {
    test.skip(!isDesktop(page), 'modal de rota só no desktop')
    await loadCatalog(page)
    await page.evaluate(() => window.scrollTo(0, 1500))
    await expect.poll(() => scrollY(page)).toBe(1500)
    const hearts = page.getByRole('button', { name: /^Favoritar .+/ })
    const inView = await hearts.evaluateAll((els) =>
      els.findIndex((el) => {
        const r = el.getBoundingClientRect()
        return r.top > 80 && r.bottom < window.innerHeight - 80
      }),
    )
    expect(inView).toBeGreaterThanOrEqual(0)
    await hearts.nth(inView).click()
    await expect(loginDialog(page)).toBeVisible()
    await expectRestored(page, 1500)
    await page.keyboard.press('Escape')
    await expect(loginDialog(page)).toHaveCount(0)
    await expectRestored(page, 1500)
  })

  test('breadcrumb Mercado em /pagamento leva a /#catalogo com a seção no topo', async ({
    page,
  }) => {
    test.skip(!isDesktop(page), 'o breadcrumb é desktop')
    await readyToConfirm(page)
    await page
      .getByRole('navigation', { name: 'Você está em' })
      .getByRole('link', { name: 'Mercado' })
      .click()
    await expect(cardNames(page).first()).toBeVisible()
    await expect.poll(() => new URL(page.url()).hash).toBe('#catalogo')
    await expect.poll(() => catalogTop(page)).toBeLessThanOrEqual(2)
    expect(await catalogTop(page)).toBeGreaterThanOrEqual(-2)
  })

  test('recibo fechado no desktop mantém o scroll', async ({ page }) => {
    test.skip(!isDesktop(page), 'modal de rota só no desktop')
    await readyToConfirm(page)
    await page.getByRole('button', { name: 'Confirmar compra' }).click()
    await expect.poll(async () => (await listOrders(page)).length).toBe(1)
    const [order] = await listOrders(page)
    await page.evaluate((id) => window.__kurioMock?.settleOrder(id, 'confirmed'), order!.id)
    await gotoApp(page, `/pedido/${order!.id}`)
    const dialog = page.getByRole('dialog', { name: 'Recibo do pedido' })
    await expect(dialog).toBeVisible()
    await page.evaluate((y) => window.scrollTo(0, y), SCROLL)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
    const y = await scrollY(page)
    await dialog.getByRole('button', { name: /Close|Fechar/i }).click()
    await expect(dialog).toHaveCount(0)
    await expectRestored(page, y)
  })
})
