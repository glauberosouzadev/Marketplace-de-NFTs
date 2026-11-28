import { describe, expect, it } from 'vitest'
import { applyPageMeta, formatTitle } from './use-page-meta'

function fakeDocument() {
  const metas: Array<{ name: string; content: string }> = []
  const doc = {
    title: '',
    head: {
      querySelector: () => metas[0] ?? null,
      append: (m: { name: string; content: string }) => metas.push(m),
    },
    createElement: () => ({ name: '', content: '' }),
  }
  return { doc: doc as unknown as Document, metas }
}

describe('applyPageMeta', () => {
  it('formata o título com o nome do site', () => {
    expect(formatTitle('Carrinho')).toBe('Carrinho | Kurio')
  })

  it('define título e cria a meta description', () => {
    const { doc, metas } = fakeDocument()
    applyPageMeta(doc, 'Carrinho', 'Revise seus itens.')
    expect(doc.title).toBe('Carrinho | Kurio')
    expect(metas).toEqual([{ name: 'description', content: 'Revise seus itens.' }])
  })

  it('atualiza a meta existente sem duplicá-la', () => {
    const { doc, metas } = fakeDocument()
    applyPageMeta(doc, 'A', 'Descrição A')
    applyPageMeta(doc, 'B', 'Descrição B')
    expect(doc.title).toBe('B | Kurio')
    expect(metas).toHaveLength(1)
    expect(metas[0]?.content).toBe('Descrição B')
  })
})
