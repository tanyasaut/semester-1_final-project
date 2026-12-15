import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { read, write } from './storage.mjs'
import { fits, remaining } from '../src/domain/availability.ts'
import { bookingInput, record } from '../src/domain/validation.ts'

function json(response, status, value, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  })
  response.end(JSON.stringify(value))
}

const errors = {
  INVALID_JSON: [400, 'Не удалось прочитать JSON.'],
  VALIDATION_ERROR: [400, 'Проверьте поля запроса.'],
  NOT_FOUND: [404, 'Запись или маршрут не найдены.'],
  METHOD_NOT_ALLOWED: [405, 'Метод недоступен для этого маршрута.'],
  CAPACITY_EXCEEDED: [409, 'Столько свободных мест уже нет.'],
  UNSUPPORTED_MEDIA_TYPE: [415, 'Ожидается application/json.'],
  STORAGE_ERROR: [500, 'Не удалось прочитать или сохранить данные.'],
}

function failure(response, code, headers) {
  const [status, message] = errors[code]
  json(response, status, { error: { code, message } }, headers)
}

let pending = Promise.resolve()

async function api(request, response, path) {
  const item = /^\/api\/items\/([^/]+)$/.exec(path)
  const booking = /^\/api\/bookings\/([^/]+)$/.exec(path)
  const methods =
    item || path === '/api/items'
      ? ['GET']
      : booking
        ? ['PATCH']
        : path === '/api/bookings'
          ? ['GET', 'POST']
          : []
  if (!methods.length) return failure(response, 'NOT_FOUND')
  if (!methods.includes(request.method))
    return failure(response, 'METHOD_NOT_ALLOWED', { Allow: methods.join(', ') })

  let input
  if (request.method !== 'GET') {
    if (
      request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json'
    ) {
      return failure(response, 'UNSUPPORTED_MEDIA_TYPE')
    }
    let body
    try {
      let raw = ''
      let tooLarge = false
      request.setEncoding('utf8')
      for await (const chunk of request) {
        if (tooLarge) continue
        if (raw.length + chunk.length > 4096) {
          tooLarge = true
          continue
        }
        raw += chunk
      }
      if (tooLarge) return failure(response, 'VALIDATION_ERROR')
      body = JSON.parse(raw)
    } catch {
      return failure(response, 'INVALID_JSON')
    }
       if (request.method === 'POST') {
      if (record(body) && Number.isInteger(body.quantity) && body.quantity > 3) {
        return json(response, 400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Можно забронировать не более 3 мест.',
          },
        })
      }
      input = bookingInput(body)
      if (!input) return failure(response, 'VALIDATION_ERROR')
    } else if (!record(body) || Object.keys(body).length !== 1 || body.status !== 'cancelled') {
      return failure(response, 'VALIDATION_ERROR')
    }
  }


  const operation = pending.then(async () => {
    const state = await read()
    const withRemaining = (entry) => ({
      ...entry,
      remaining: remaining(entry.capacity, entry.id, state.bookings),
    })
    if (input) {
      const offer = state.items.find((entry) => entry.id === input.itemId)
      if (!offer) return failure(response, 'NOT_FOUND')
      if (!fits(input.quantity, withRemaining(offer).remaining))
        return failure(response, 'CAPACITY_EXCEEDED')
      const created = {
        ...input,
        id: randomUUID(),
        status: 'active',
        createdAt: new Date().toISOString(),
      }
      state.bookings.unshift(created)
      await write(state)
      return json(response, 201, created)
    }
    if (booking) {
      const entry = state.bookings.find((candidate) => candidate.id === booking[1])
      if (!entry) return failure(response, 'NOT_FOUND')
      if (entry.status === 'active') {
        entry.status = 'cancelled'
        await write(state)
      }
      return json(response, 200, entry)
    }
    if (item) {
      const entry = state.items.find((candidate) => candidate.id === item[1])
      return entry ? json(response, 200, withRemaining(entry)) : failure(response, 'NOT_FOUND')
    }
    if (path === '/api/items') return json(response, 200, state.items.map(withRemaining))
    return json(
      response,
      200,
      state.bookings.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    )
  })
  pending = operation.catch(() => {})
  await operation
}

const dist = resolve('dist')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

export async function handleRequest(request, response) {
  try {
    const path = new URL(request.url, 'http://localhost').pathname
    if (path === '/api' || path.startsWith('/api/')) return await api(request, response, path)
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return failure(response, 'METHOD_NOT_ALLOWED', { Allow: 'GET, HEAD' })
    const file = resolve(dist, path === '/' ? 'index.html' : '.' + path)
    if (!file.startsWith(dist + sep)) return failure(response, 'NOT_FOUND')
    const content = await readFile(file)
    response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
    response.end(request.method === 'HEAD' ? undefined : content)
  } catch (error) {
    if (error.code === 'ENOENT') return failure(response, 'NOT_FOUND')
    console.error(error)
    if (!response.headersSent) failure(response, 'STORAGE_ERROR')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 3005)
  const host = process.env.HOST || '127.0.0.1'
  const server = createServer(handleRequest)
  server.on('error', (error) => {
    console.error('Не удалось запустить сервер:', error.message)
    process.exitCode = 1
  })
  server.listen(port, host, () => console.log('Кулинарная студия: порт %s', port))
}
