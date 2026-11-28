import type { Favorite } from '@/contracts'
import { mutateDb } from './store'

export function addFavorite(userId: string, nftId: string): void {
  mutateDb((db) => {
    if (db.favorites.some((f) => f.userId === userId && f.nftId === nftId)) return
    db.favorites.push({ userId, nftId, createdAt: new Date().toISOString() })
  })
}

export function removeFavorite(userId: string, nftId: string): void {
  mutateDb((db) => {
    db.favorites = db.favorites.filter((f) => !(f.userId === userId && f.nftId === nftId))
  })
}

export function listFavorites(favorites: readonly Favorite[], userId: string): Favorite[] {
  return favorites
    .filter((f) => f.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
