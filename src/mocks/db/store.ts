import { clearPersisted, loadState, saveState } from './persist'
import { buildSeed } from './seed'
import type { DbState } from './types'

let state: DbState | null = null

export function getDb(): DbState {
  if (!state) {
    state = loadState() ?? buildSeed()
    saveState(state)
  }
  return state
}

export function mutateDb<T>(mutation: (db: DbState) => T): T {
  const draft = structuredClone(getDb())
  const result = mutation(draft)
  state = draft
  saveState(draft)
  return result
}

export function nextVersion(current: number): number {
  return current + 1
}

export function nextEventId(): string {
  return mutateDb((db) => {
    db.meta.eventSeq += 1
    return `evt-${String(db.meta.eventSeq).padStart(6, '0')}`
  })
}

export function resetDb(): DbState {
  clearPersisted()
  state = buildSeed()
  return state
}
