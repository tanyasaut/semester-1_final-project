import type { Booking } from '../models/types'

export function remaining(capacity: number, itemId: string, bookings: readonly Booking[]): number {
  return bookings.reduce(
    (total, booking) =>
      booking.itemId === itemId && booking.status === 'active' ? total - booking.quantity : total,
    capacity,
  )
}

export function validQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}

export function fits(quantity: unknown, available: number): boolean {
  return validQuantity(quantity) && quantity <= available
}
