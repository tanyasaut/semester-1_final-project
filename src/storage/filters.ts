import { category, record } from '../domain/validation'
import type { Item } from '../models/types'

export interface Filters {
  query: string
  category: Item['category'] | ''
}

const key = 'warm-table:filters'

export function readFilters(): Filters {
  const raw = sessionStorage.getItem(key)
  if (raw === null) return { query: '', category: '' }
  const filters: unknown = JSON.parse(raw)
  if (
    !record(filters) ||
    typeof filters.query !== 'string' ||
    (filters.category !== '' && !category(filters.category))
  )
    throw new Error('Некорректные фильтры')
  return { query: filters.query, category: filters.category }
}

export function saveFilters(filters: Filters): void {
  sessionStorage.setItem(key, JSON.stringify(filters))
}
