import { queryOptions, useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/app/query-keys'
import type { User } from '@/contracts'
import { getSession as fetchSession } from '@/http/endpoints/auth'
import { getSession as readStoredSession } from '@/lib/storage'

/** Sem token local não consulta a API; com token, revalida no boot (FR-42, SDD-06). */
export const sessionQuery = () =>
  queryOptions({
    queryKey: queryKeys.session(),
    // Sem `signal` de propósito: o guard das rotas (`ensureQueryData` no beforeLoad) roda antes de
    // haver observer; ao montar e desmontar o primeiro (StrictMode no dev), o React Query cancelaria
    // a requisição e o guard falharia com CancelledError.
    queryFn: async (): Promise<User | null> => {
      if (!readStoredSession()) return null
      const { user } = await fetchSession()
      return user
    },
    staleTime: Infinity,
    retry: 0,
  })

export const useSession = () => useQuery(sessionQuery())
