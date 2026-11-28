import { expect, test, type Page } from '@playwright/test'
import { gotoApp } from './support'

const API_ERROR = 'E-mail ou senha incorretos.'

const summary = (page: Page) => page.getByRole('region', { name: 'Resumo do pedido' })
const discount = (page: Page) =>
  summary(page)
    .locator('dt', { hasText: /^Desconto do lançamento$/ })
    .locator('xpath=following-sibling::dd[1]')

async function addToCart(page: Page, quantity: number): Promise<void> {
  await gotoApp(page, '/nft/nft-001')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByLabel('Qtd.').fill(String(quantity))
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
  const notice = page.getByText(/^Adicionado ao carrinho:/)
  await expect(notice).toBeVisible()
  await notice.locator('xpath=following-sibling::button').click()
  await expect(notice).toHaveCount(0)
}

test.describe('@main correções de entrada: cupom, login/cadastro e quantidade', () => {
  test('F-07: cupom aceita caixa e espaços e mantém mensagens distintas', async ({ page }) => {
    await addToCart(page, 2)
    await gotoApp(page, '/carrinho')
    const field = summary(page).getByLabel('Código promocional')
    const apply = summary(page).getByRole('button', { name: 'Aplicar' })
    await expect(discount(page)).toHaveText('(-) 0 ETH')

    await field.fill('expirado20')
    await apply.click()
    await expect(summary(page).getByRole('alert')).toHaveText('Este cupom expirou.')

    await field.fill(' kurio10 ')
    await apply.click()
    await expect(discount(page)).toHaveText('(-) 0.238 ETH')
  })

  test('F-04: login com senha errada foca o e-mail e a mensagem some ao editar ou ao enviar vazio', async ({
    page,
  }) => {
    await gotoApp(page, '/login')
    const email = page.getByPlaceholder('contato@email.com')
    const password = page.getByPlaceholder('Senha', { exact: true })
    const submit = page.getByRole('button', { name: 'Entrar', exact: true })
    const apiError = page.locator('form').getByRole('alert').filter({ hasText: API_ERROR })

    await email.fill('ana@kurio.test')
    await password.fill('SenhaErrada1')
    await submit.click()
    await expect(apiError).toBeVisible()
    await expect(email).toBeFocused()

    await password.fill('SenhaErrada2')
    await expect(apiError).toHaveCount(0)

    await submit.click()
    await expect(apiError).toBeVisible()
    await email.fill('')
    await password.fill('')
    await expect(apiError).toHaveCount(0)

    await submit.click()
    await expect(page.getByText(API_ERROR)).toHaveCount(0)
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('F-04: cadastro com e-mail em uso foca o campo certo e o erro some ao editar', async ({
    page,
  }) => {
    await gotoApp(page, '/cadastro')
    const username = page.getByPlaceholder('Nome de usuário')
    const email = page.getByPlaceholder('Digite seu e-mail')
    await username.fill('novo.colecionador')
    await email.fill('ana@kurio.test')
    await page.getByPlaceholder('Senha', { exact: true }).fill('Segura123')
    await page.getByPlaceholder('Confirmar senha').fill('Segura123')
    await page.getByRole('button', { name: /^Criar (conta|perfil)$/ }).click()

    await expect(email).toHaveAccessibleDescription('Este e-mail já está em uso.')
    await expect(email).toBeFocused()

    await email.fill('outro@kurio.test')
    await expect(email).toHaveAttribute('aria-invalid', 'false')
    await expect(page.getByText('Este e-mail já está em uso.')).toHaveCount(0)
  })

  test('F-11: Qtd. normaliza ao sair do campo e o Adicionar respeita o limite', async ({
    page,
  }) => {
    await gotoApp(page, '/nft/nft-001')
    const qty = page.getByLabel('Qtd.')
    await expect(qty).toHaveValue('1')

    for (const [typed, expected] of [
      ['0', '1'],
      ['abc', '1'],
      ['-3', '1'],
      ['999', '3'],
    ] as const) {
      await qty.fill(typed)
      await qty.blur()
      await expect(qty).toHaveValue(expected)
    }

    await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
    await expect(page.getByText(/^Adicionado ao carrinho:/)).toBeVisible()
    await gotoApp(page, '/carrinho')
    await expect(
      page
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading', { name: 'Emerald Ape' }) })
        .getByLabel('Quantidade', { exact: true }),
    ).toHaveText('3')
  })
})
