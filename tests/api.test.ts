import { afterEach, expect, it, vi } from 'vitest'
import { getItems } from '../src/api/client'

afterEach(() => vi.unstubAllGlobals())

it('U4: передаёт ошибку сервера', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(Response.json({ error: { message: 'Отказ записи' } }, { status: 500 })),
  )
  await expect(getItems()).rejects.toMatchObject({ status: 500, message: 'Отказ записи' })
})

it('U4: обрабатывает отказ транспорта', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  await expect(getItems()).rejects.toThrow('Нет связи')
})

it('U4: возвращает проверенные данные', async () => {
  const item = {
    id: 'item-a',
    title: 'Паста',
    category: 'main',
    description: 'Приготовим домашнюю пасту и лёгкий соус из томатов.',
    feature: 'Тальятелле',
    capacity: 5,
    remaining: 3,
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([item])))
  await expect(getItems()).resolves.toEqual([item])
})
