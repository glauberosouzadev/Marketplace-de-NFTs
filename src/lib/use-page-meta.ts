import { useEffect } from 'react'

const SITE_NAME = 'Kurio'

export const formatTitle = (title: string): string => `${title} | ${SITE_NAME}`

export function applyPageMeta(doc: Document, title: string, description: string): void {
  doc.title = formatTitle(title)
  let meta = doc.head.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.name = 'description'
    doc.head.append(meta)
  }
  meta.content = description
}

export function usePageMeta(title: string, description: string): void {
  useEffect(() => {
    applyPageMeta(document, title, description)
  }, [title, description])
}
