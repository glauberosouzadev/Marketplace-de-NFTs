import { expect, test, type Page } from '@playwright/test'
import { gotoApp } from './support'
import { fixClock, settleVisuals } from './support/stabilize'

const ANA = { email: 'ana@kurio.test', password: 'Kurio@2026' }
const SEED_NFTS: [string, string] = ['/nft/nft-001', '/nft/nft-002']

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await fixClock(page)
})

async function login(page: Page): Promise<void> {
  await gotoApp(page, '/login')
  await page.getByPlaceholder('contato@email.com').fill(ANA.email)
  await page.getByPlaceholder('Senha', { exact: true }).fill(ANA.password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

async function addToCart(page: Page, path: string): Promise<void> {
  await gotoApp(page, path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  const notice = page.getByText(/^Adicionado ao carrinho:/)
  await expect(notice).toBeVisible()
  await notice.locator('xpath=following-sibling::button').click()
  await expect(notice).toHaveCount(0)
}

async function capture(page: Page, name: string): Promise<void> {
  await settleVisuals(page)
  await expect(page).toHaveScreenshot(name, { fullPage: true, animations: 'disabled' })
}

test.describe('regressão visual @main', () => {
  test('Início', async ({ page }) => {
    await gotoApp(page, '/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(page.locator('a[href^="/nft/"]').first()).toBeVisible()
    await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)
    await capture(page, 'inicio.png')
  })

  test('Detalhe do NFT', async ({ page }) => {
    await gotoApp(page, SEED_NFTS[0])
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await capture(page, 'detalhe.png')
  })

  test('Carrinho com 2 itens do seed', async ({ page }) => {
    for (const path of SEED_NFTS) await addToCart(page, path)
    await gotoApp(page, '/carrinho')
    await expect(page.getByRole('heading', { level: 1, name: 'Carrinho de NFTs' })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ has: page.getByRole('heading') })).toHaveCount(
      2,
    )
    await capture(page, 'carrinho.png')
  })

  test('Pagamento com usuário A logado', async ({ page }) => {
    await login(page)
    await addToCart(page, SEED_NFTS[0])
    await gotoApp(page, '/pagamento')
    await expect(page.getByRole('heading', { level: 2, name: 'Seus NFTs' })).toBeVisible()
    await expect(page.getByText('Subtotal').last()).toBeVisible()
    await capture(page, 'pagamento.png')
  })
})
