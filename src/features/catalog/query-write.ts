export function shouldWriteQuery(value: string, currentQ: string): boolean {
  return value !== currentQ
}
