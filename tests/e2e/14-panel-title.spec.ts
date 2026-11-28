import { expect, test } from '@playwright/test'
import { gotoApp } from './support'

test.describe('@main painel de cenários e título por rota', () => {
  test('sem panel=1 (produção) e com panel=0 o painel não é montado nem baixado', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (r) => {
      if (/\/mount[-.]/.test(r.url()) || r.url().includes('scenario-panel')) chunks.push(r.url())
    })
    await gotoApp(page, '/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(page.getByRole('complementary', { name: /Painel de cenários/ })).toHaveCount(0)
    expect(chunks).toEqual([])
  })

  test('sem ?panel=1 o botão Cenários não existe e com ?panel=1 existe (produção)', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /Cenários/ })).toHaveCount(0)

    await page.goto('/?panel=1')
    await expect(page.getByRole('button', { name: /Cenários/ })).toHaveCount(1)
  })

  test('?scenario=S-03 funciona sem painel e o botão segue ausente', async ({ page }) => {
    await page.goto('/?scenario=S-03')
    await expect(
      page.getByRole('alert').filter({ hasText: 'Não foi possível carregar os NFTs' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: /Cenários/ })).toHaveCount(0)
  })

  test('com panel=1 o painel aparece colapsado e abre por teclado com aria-expanded', async ({
    page,
  }) => {
    await page.goto('/?panel=1')
    const toggle = page.getByRole('button', { name: /^Cenários:/ })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('combobox', { name: 'Cenário' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resetar' })).toBeVisible()
  })

  test('título e description por rota, e console limpo', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text())
    })
    page.on('pageerror', (e) => problems.push(e.message))

    await gotoApp(page, '/')
    await expect(page).toHaveTitle('Início | Kurio')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S+/)

    await gotoApp(page, '/nft/nft-001')
    await expect(page.getByRole('heading', { level: 1, name: 'Emerald Ape' })).toBeVisible()
    await expect(page).toHaveTitle('Emerald Ape #042 | Kurio')

    await gotoApp(page, '/login')
    await expect(page).toHaveTitle(/ \| Kurio$/)
    await expect(page).not.toHaveTitle('Início | Kurio')

    expect(problems).toEqual([])
  })
})
