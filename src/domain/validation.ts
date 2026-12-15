import { validQuantity } from './availability.ts'
import type { Booking, BookingInput, Item } from '../models/types'

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function category(value: unknown): value is Item['category'] {
  return value === 'bread' || value === 'main' || value === 'dessert'
}

export function validName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 60 //3
}

export function validEmail(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length <= 120 &&
    /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value.trim())
  )
}

export function bookingInput(value: unknown): BookingInput | null {
  if (
    !record(value) ||
    Object.keys(value).some(
      (key) => !['itemId', 'name', 'email', 'quantity', 'comment'].includes(key),
    )
  )
    return null
  const { itemId, name, email, quantity, comment = '' } = value
  if (
    typeof itemId !== 'string' ||
    !itemId.trim() ||
    !validName(name) ||
    !validEmail(email) ||
    !validQuantity(quantity) ||
    typeof comment !== 'string' ||
    comment.length > 200 //100
  )
    return null
  return { itemId, name: name.trim(), email: email.trim(), quantity, comment }
}

export function parseQuantity(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return undefined
  const quantity = Number(value.trim())
  return validQuantity(quantity) ? quantity : undefined
}

export function isBooking(value: unknown): value is Booking {
  if (!record(value)) return false
  const { id, status, createdAt, ...input } = value
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    (status === 'active' || status === 'cancelled') &&
    typeof createdAt === 'string' &&
    Number.isFinite(Date.parse(createdAt)) &&
    typeof input.comment === 'string' &&
    bookingInput(input) !== null
  )
}

export function isItem(value: unknown): value is Item {
  if (!record(value)) return false
  const { id, title, description, feature, capacity, remaining } = value
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    typeof title === 'string' &&
    title.trim().length >= 3 &&
    title.trim().length <= 80 &&
    category(value.category) &&
    typeof description === 'string' &&
    description.length >= 40 &&
    description.length <= 400 &&
    typeof feature === 'string' &&
    feature.length >= 1 &&
    feature.length <= 80 &&
    typeof capacity === 'number' &&
    Number.isInteger(capacity) &&
    capacity >= 3 &&
    capacity <= 20 &&
    typeof remaining === 'number' &&
    Number.isInteger(remaining) &&
    remaining >= 0 &&
    remaining <= capacity
  )
}
