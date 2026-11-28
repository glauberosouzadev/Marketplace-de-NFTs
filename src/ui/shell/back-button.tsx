import { useRouter } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'

export function BackButton() {
  const router = useRouter()
  return (
    <button
      type="button"
      aria-label="Voltar"
      onClick={() => router.history.back()}
      className="bg-card text-primary focus-visible:ring-ring grid size-10 place-items-center rounded-full outline-none focus-visible:ring-2 lg:hidden"
    >
      <ChevronLeft aria-hidden className="size-5" />
    </button>
  )
}
