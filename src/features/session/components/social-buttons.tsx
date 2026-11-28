import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { noticeBus } from '@/realtime/notices'
import { Button } from '@/ui/button'
import { createAnnouncer } from './announcer'

const AnnounceContext = createContext<(text: string) => void>(() => {})

/** Uma única região `role="status"` para todos os gatilhos inertes (o modal esconde a global). */
export function UnavailableNoticeProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState('')
  const announcer = useMemo(() => createAnnouncer(setText), [])
  useEffect(() => announcer.cancel, [announcer])
  return (
    <AnnounceContext.Provider value={announcer.announce}>
      {children}
      <span role="status" className="sr-only">
        {text}
      </span>
    </AnnounceContext.Provider>
  )
}

export function UnavailableButton({
  feature,
  onClick,
  ...props
}: ComponentProps<'button'> & { feature: string }) {
  const announce = useContext(AnnounceContext)
  const text = `${feature} indisponível na demonstração.`
  return (
    <button
      type="button"
      {...props}
      onClick={(event) => {
        onClick?.(event)
        announce(text)
        noticeBus.publish({ id: 'auth-unavailable', politeness: 'polite', text })
      }}
    />
  )
}

const BRAND_MARKS = {
  Google: (
    <svg viewBox="0 0 24 24" className="size-5">
      <path
        fill="#4285F4"
        d="M22.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h5.9a5.05 5.05 0 0 1-2.19 3.31v2.75h3.55c2.08-1.92 3.28-4.74 3.28-8.3Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.55-2.75c-.98.66-2.24 1.06-3.73 1.06-2.87 0-5.3-1.94-6.17-4.55H2.17v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.83 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.17a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.35c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.17 7.06l3.66 2.84C6.7 7.29 9.13 5.35 12 5.35Z"
      />
    </svg>
  ),
  Facebook: (
    <svg viewBox="0 0 24 24" className="size-5">
      <path
        fill="#3B5998"
        d="M14 8V6.5c0-.7.2-1 1.2-1H17V2h-2.8C11.3 2 10 3.7 10 6v2H7.5v3.5H10V22h4V11.5h2.8L17.5 8H14Z"
      />
    </svg>
  ),
}

function Brand({ feature }: { feature: keyof typeof BRAND_MARKS }) {
  return (
    <span aria-hidden className="grid size-5 place-items-center">
      {BRAND_MARKS[feature]}
    </span>
  )
}

function SocialButton({ feature }: { feature: keyof typeof BRAND_MARKS }) {
  return (
    <Button asChild variant="outline" size="sm" className="h-10 w-full rounded-sm text-xs">
      <UnavailableButton feature={`Entrar com ${feature}`}>
        <Brand feature={feature} />
        Continuar com {feature}
      </UnavailableButton>
    </Button>
  )
}

export function SocialButtons() {
  return (
    <div className="grid gap-3 max-lg:gap-4">
      <div className="flex items-center gap-3 text-xs">
        <span aria-hidden className="bg-border h-px flex-1" />
        <span>Ou continue com</span>
        <span aria-hidden className="bg-border h-px flex-1" />
      </div>
      <SocialButton feature="Google" />
      <SocialButton feature="Facebook" />
    </div>
  )
}
