import { isBooking, isItem, record } from '../domain/validation'
import type { BookingInput } from '../models/types'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

function arrayOf<T>(check: (value: unknown) => value is T): (value: unknown) => value is T[] {
  return (value): value is T[] => Array.isArray(value) && value.every(check)
}

export async function request<T>(
  path: string,
  check: (value: unknown) => value is T,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(path, options).catch(() => {
    throw new Error('Нет связи с сервером. Обновите список перед повторной отправкой.')
  })
  const value: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = record(value) ? value.error : null
    const message =
      record(error) && typeof error.message === 'string' ? error.message : 'Сервер отклонил запрос.'
    throw new ApiError(response.status, message)
  }
  if (!check(value)) throw new Error('Ответ сервера имеет неверный формат.')
  return value
}

const send = (method: string, value: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
})

export const getItems = () => request('/api/items', arrayOf(isItem))
export const getBookings = () => request('/api/bookings', arrayOf(isBooking))
export const createBooking = (input: BookingInput) =>
  request('/api/bookings', isBooking, send('POST', input))
export const cancelBooking = (id: string) =>
  request(
    '/api/bookings/' + encodeURIComponent(id),
    isBooking,
    send('PATCH', { status: 'cancelled' }),
  )
