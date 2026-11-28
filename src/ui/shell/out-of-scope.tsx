import type { ButtonHTMLAttributes } from 'react'
import { noticeBus } from '@/realtime/notices'

export const OUT_OF_SCOPE_TEXT = 'Página não incluída nesta demonstração'

export function publishOutOfScope(): void {
  noticeBus.publish({ id: 'out-of-scope', politeness: 'polite', text: OUT_OF_SCOPE_TEXT })
}

export function OutOfScopeButton({
  onClick,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      onClick={(event) => {
        onClick?.(event)
        publishOutOfScope()
      }}
      {...props}
    />
  )
}
