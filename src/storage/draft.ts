import { record } from '../domain/validation'

export interface Draft {
  itemId: string
  name: string
  email: string
  quantity: string
  comment: string
}

const key = 'warm-table:draft:defense'

export function readDraft(): Draft | null {
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  const draft: unknown = JSON.parse(raw)
  if (!record(draft)) throw new Error('Некорректный черновик')
  const { itemId, name, email, quantity, comment } = draft
  if (
    typeof itemId !== 'string' ||
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof quantity !== 'string' ||
    typeof comment !== 'string'
  )
    throw new Error('Некорректный черновик')
  return { itemId, name, email, quantity, comment }
}

export function saveDraft(draft: Draft): void {
  localStorage.setItem(key, JSON.stringify(draft))
}

export function clearDraft(): void {
  localStorage.removeItem(key)
}
