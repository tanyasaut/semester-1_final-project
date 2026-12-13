import { describe, expect, it } from 'vitest'
import { fits, remaining, validQuantity } from '../src/domain/availability'
import { bookingInput, parseQuantity } from '../src/domain/validation'
import type { Booking } from '../src/models/types'

const input = { itemId: 'item-a', name: ' Анна ', email: ' anna@example.ru ', quantity: 2 }

function booking(id: string, fields: Partial<Booking> = {}): Booking {
  return {
    ...input,
    id,
    status: 'active',
    comment: '',
    createdAt: '2026-12-11T00:00:00.000Z',
    ...fields,
  }
}

describe('U1: остаток', () => {
  it('учитывает только активные заявки выбранного занятия', () => {
    const bookings = Object.freeze([
      Object.freeze(booking('one')),
      Object.freeze(booking('two', { quantity: 1 })),
      Object.freeze(booking('other', { itemId: 'item-b' })),
      Object.freeze(booking('cancelled', { status: 'cancelled' })),
    ])
    expect(remaining(5, 'item-a', [])).toBe(5)
    expect(remaining(5, 'item-a', bookings)).toBe(2)
    expect(bookings.map((item) => item.quantity)).toEqual([2, 1, 2, 2])
  })
})

describe('U2: количество', () => {
  it.each([1, 5])('разрешает %s', (value) => expect(validQuantity(value)).toBe(true))
  it.each([0, 2.5, 6, '2'])('отклоняет %s', (value) => expect(validQuantity(value)).toBe(false))
  it('различает точный остаток, превышение и заполненное занятие', () => {
    expect(fits(1, remaining(5, 'item-a', [booking('one', { quantity: 4 })]))).toBe(true)
    expect(fits(2, 1)).toBe(false)
    expect(fits(1, 0)).toBe(false)
  })
})

describe('U3: ввод', () => {
  it('различает пустое, неверный тип и число с пробелами', () => {
    expect(parseQuantity(' ')).toBeUndefined()
    expect(parseQuantity(2)).toBeUndefined()
    expect(parseQuantity(' 2 ')).toBe(2)
  })
  it('нормализует поля и отклоняет неизвестные поля и неверные значения', () => {
    expect(bookingInput(input)).toMatchObject({
      name: 'Анна',
      email: 'anna@example.ru',
      comment: '',
    })
    expect(bookingInput({ ...input, quantity: '2' })).toBeNull()
    expect(bookingInput({ ...input, status: 'pending' })).toBeNull()
    expect(bookingInput({ ...input, itemId: null })).toBeNull()
  })
})
