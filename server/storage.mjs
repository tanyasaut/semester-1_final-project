import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { isBooking, isItem, record } from '../src/domain/validation.ts'
import { remaining } from '../src/domain/availability.ts'

const directory = resolve(process.env.DATA_DIR || '.runtime')
const filename = join(directory, 'studio.json')
const seed = new URL('../data/items.json', import.meta.url)

export async function write(state) {
  await mkdir(directory, { recursive: true })
  const temporary = filename + '.tmp'
  try {
    await writeFile(temporary, JSON.stringify(state, null, 2) + '\n')
    await rename(temporary, filename)
  } finally {
    await rm(temporary, { force: true }).catch(() => {})
  }
}

export async function reset() {
  const items = JSON.parse(await readFile(seed, 'utf8'))
  await write({ items, bookings: [] })
}

export async function read() {
  let raw
  try {
    raw = await readFile(filename, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    await reset()
    raw = await readFile(filename, 'utf8')
  }
  const state = JSON.parse(raw)
  if (
    !record(state) ||
    !Array.isArray(state.items) ||
    !Array.isArray(state.bookings) ||
    !state.items.every((item) => record(item) && isItem({ ...item, remaining: item.capacity })) ||
    !state.bookings.every(isBooking)
  )
    throw new Error('Некорректный файл студии')
  const ids = new Set(state.items.map((item) => item.id))
  if (
    ids.size !== state.items.length ||
    new Set(state.bookings.map((booking) => booking.id)).size !== state.bookings.length ||
    state.bookings.some((booking) => !ids.has(booking.itemId)) ||
    state.items.some((item) => remaining(item.capacity, item.id, state.bookings) < 0)
  ) {
    throw new Error('Несогласованные данные студии')
  }
  return state
}
