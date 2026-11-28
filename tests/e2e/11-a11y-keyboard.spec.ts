import { expect, test, type Page } from '@playwright/test'
import { gotoApp } from './support'
import { listOrders, readyToConfirm } from './support/checkout'

const DESKTOP_MIN = 1024
const EMPTY_CART_REASON = 'Adicione ao menos um NFT ao carrinho para finalizar.'

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= DESKTOP_MIN

/** Tab até o alvo receber foco; o limite evita laço infinito se o foco nunca chegar. */
async function tabUntilFocused(page: Page, target: ReturnType<Page['locator']>, max = 60) {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error(`foco não chegou ao alvo em ${max} Tabs`)
}

/** Tab dentro do diálogo: o foco nunca pode sair dele, mesmo após mais Tabs que elementos. */
async function expectFocusTrapped(page: Page, dialog: ReturnType<Page['getByRole']>, tabs = 25) {
  for (let i = 0; i < tabs; i += 1) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }
  for (let i = 0; i < tabs; i += 1) {
    await page.keyboard.press('Shift+Tab')
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }
}

test.describe('@main E2E-11 teclado, foco de diálogos e validação', () => {
  test('(1) desktop: ação do card aparece quando recebe foco por Tab', async ({ page }) => {
    test.skip(!isDesktop(page), 'ações de hover/foco do card: cenário desktop')
    await gotoApp(page, '/')
    const action = page.getByRole('link', { name: /^Ver edições de / }).first()
    await expect(action).toBeAttached()
    const wrapper = action.locator('xpath=..')
    await expect(wrapper).toHaveCSS('opacity', '0')

    await tabUntilFocused(page, action)

    await expect(action).toBeFocused()
    await expect(wrapper).toHaveCSS('opacity', '1')
  })

  test('(2) mobile: drawer de filtros prende o foco, Esc fecha e devolve o foco ao gatilho', async ({
    page,
  }) => {
    test.skip(isDesktop(page), 'drawer só abaixo de 1024 px')
    await gotoApp(page, '/')
    const trigger = page.getByRole('button', { name: 'Filtros' })
    await trigger.focus()
    await page.keyboard.press('Enter')
    const drawer = page.getByRole('dialog', { name: 'Filtros' })
    await expect(drawer).toBeVisible()

    await expectFocusTrapped(page, drawer)
    await page.keyboard.press('Escape')

    await expect(drawer).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('(3) /login: modal no desktop (foco preso, abas por Tab, Esc volta ao Início); página no mobile', async ({
    page,
  }) => {
    await gotoApp(page, '/login')
    if (!isDesktop(page)) {
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
      return
    }
    const modal = page.getByRole('dialog', { name: 'Entrar' })
    await expect(modal).toBeVisible()
    await expectFocusTrapped(page, modal)

    const tabs = modal.getByRole('navigation', { name: 'Entrar ou criar conta' })
    const login = tabs.getByRole('link', { name: 'Entrar', exact: true })
    const register = tabs.getByRole('link', { name: 'Criar conta' })
    await expect(login).toHaveAttribute('aria-current', 'page')
    await tabUntilFocused(page, login)
    await page.keyboard.press('Tab')
    await expect(register).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/cadastro/)
    await expect(page.getByRole('dialog', { name: 'Criar conta' })).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/\/(login|cadastro)/)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  })

  test('(4) recibo do pedido: modal no desktop com foco preso e Esc; página no mobile', async ({
    page,
  }) => {
    await readyToConfirm(page)
    await page.getByRole('button', { name: 'Confirmar compra' }).click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Aguardando confirmação' }),
    ).toBeVisible()
    const [order] = await listOrders(page)
    expect(order).toBeDefined()

    await gotoApp(page, `/pedido/${order?.id}`)
    const receipt = page.getByRole('dialog', { name: 'Recibo do pedido' })
    if (!isDesktop(page)) {
      await expect(receipt).toHaveCount(0)
      await expect(page.getByText('Pedido aguardando confirmação')).toBeVisible()
      return
    }
    await expect(receipt).toBeVisible()
    await expectFocusTrapped(page, receipt)

    await page.keyboard.press('Escape')

    await expect(receipt).toHaveCount(0)
  })

  test('(5a) login vazio: erros associados aos campos e foco no primeiro inválido', async ({
    page,
  }) => {
    await gotoApp(page, '/login')
    const email = page.getByPlaceholder('contato@email.com')
    const password = page.getByPlaceholder('Senha', { exact: true })

    await page.getByRole('button', { name: 'Entrar', exact: true }).click()

    await expect(email).toBeFocused()
    for (const field of [email, password]) {
      await expect(field).toHaveAttribute('aria-invalid', 'true')
      const message = await field.getAttribute('aria-describedby')
      expect(message).toBeTruthy()
      await expect(field).toHaveAccessibleDescription(/\S/)
    }
  })

  test('(5b) cadastro inválido: foco no primeiro campo inválido, não no primeiro da tela', async ({
    page,
  }) => {
    await gotoApp(page, '/cadastro')
    const username = page.getByPlaceholder('Nome de usuário')
    const email = page.getByPlaceholder('Digite seu e-mail')
    const submit = page.getByRole('button', { name: /^Criar (conta|perfil)$/ })

    await submit.click()
    await expect(username).toBeFocused()
    await expect(username).toHaveAttribute('aria-invalid', 'true')
    await expect(username).toHaveAccessibleDescription(/\S/)

    await username.fill('ana_teste')
    await submit.click()
    await expect(email).toBeFocused()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription(/\S/)
    await expect(username).not.toHaveAttribute('aria-invalid', 'true')
  })

  test('(6) CTA bloqueado do carrinho expõe o motivo por aria-describedby', async ({ page }) => {
    await gotoApp(page, '/carrinho')
    const cta = page.getByRole('button', { name: 'Conectar e finalizar' })

    await expect(cta).toBeDisabled()
    await expect(cta).toHaveAccessibleDescription(EMPTY_CART_REASON)
  })

  test('(7) Esc no modal de login aberto por "favoritar" sem sessão devolve o foco ao gatilho', async ({
    page,
  }) => {
    test.skip(!isDesktop(page), 'modal de login só no desktop')
    await gotoApp(page, '/')
    const heart = page.getByRole('button', { name: /^Favoritar .+/ }).first()
    await expect(heart).toBeVisible()
    const label = (await heart.getAttribute('aria-label')) ?? ''
    await heart.focus()
    await page.keyboard.press('Enter')
    const modal = page.getByRole('dialog', { name: 'Entrar' })
    await expect(modal).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(modal).toHaveCount(0)
    await expect(page.getByRole('button', { name: label, exact: true })).toBeFocused()
  })

  test('(8) /carteiras aberta pelo menu não fica com ?redirect', async ({ page }) => {
    await gotoApp(page, '/login')
    await page.getByPlaceholder('contato@email.com').fill('ana@kurio.test')
    await page.getByPlaceholder('Senha', { exact: true }).fill('Kurio@2026')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).not.toHaveURL(/\/login/)
    await gotoApp(page, '/perfil')

    await page.getByRole('link', { name: 'Carteiras' }).click()

    await expect(page).toHaveURL(/\/carteiras/)
    expect(new URL(page.url()).searchParams.has('redirect')).toBe(false)
  })
})
