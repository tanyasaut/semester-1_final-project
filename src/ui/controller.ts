import { ApiError, cancelBooking, createBooking, getBookings, getItems } from '../api/client'
import { ItemCard } from '../components/item-card'
import { bookingInput, category, parseQuantity, validEmail, validName } from '../domain/validation'
import type { Booking, Item } from '../models/types'
import { clearDraft, readDraft, saveDraft } from '../storage/draft'
import { readFilters, saveFilters } from '../storage/filters'

function required(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) throw new Error('В разметке отсутствует #' + id)
  return element
}

function expectElement<T>(value: unknown, element: new () => T): T {
  if (!(value instanceof element))
    throw new Error('В разметке отсутствует ожидаемый элемент: ' + element.name)
  return value
}

function paragraph(text: string): HTMLParagraphElement {
  const node = document.createElement('p')
  node.textContent = text
  return node
}

function explain(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось выполнить действие.'
}

function statusLabel(status: Booking['status']): string {
  return status === 'active' ? 'Действует' : 'Отменена'
}

export function mount(): void {
  const form = expectElement(required('booking'), HTMLFormElement)
  const query = expectElement(required('query'), HTMLInputElement)
  const filter = expectElement(required('category'), HTMLSelectElement)
  const fields = expectElement(required('fields'), HTMLFieldSetElement)
  const submit = expectElement(required('submit'), HTMLButtonElement)

  const name = expectElement(form.elements.namedItem('name'), HTMLInputElement)
  const email = expectElement(form.elements.namedItem('email'), HTMLInputElement)
  const quantity = expectElement(form.elements.namedItem('quantity'), HTMLInputElement)
  const comment = expectElement(form.elements.namedItem('comment'), HTMLTextAreaElement)

  const cards = required('cards')
  const details = required('details')
  const list = required('bookings')
  const catalogStatus = required('catalog-status')
  const historyStatus = required('history-status')
  const storageMessage = required('storage-message')
  const formMessage = required('form-message')
  const reload = required('reload')
  let items: Item[] | undefined
  let bookings: Booking[] | undefined
  let selected = ''
  let busy = false
  let refreshing = false
  let failedRefresh = false
  const cardNodes = new Map<string, ItemCard>()

  function storage(action: () => void, message: string): void {
    try {
      action()
    } catch {
      storageMessage.hidden = false
      storageMessage.textContent = message
    }
  }

  function updateSelection(): void {
    const item = items?.find((entry) => entry.id === selected)
    for (const [id, card] of cardNodes) card.selected = id === selected
    submit.disabled = !item || item.remaining === 0 || busy || refreshing || failedRefresh
    if (!item) {
      const message =
        selected && items
          ? 'Выбранного занятия больше нет. Выберите другое, чтобы отправить сохранённые данные.'
          : selected
            ? 'Проверяем занятие из черновика.'
            : 'Выберите мастер-класс в каталоге.'
      details.replaceChildren(paragraph(message))
      return
    }
    const heading = document.createElement('h3')
    heading.textContent = item.title
    details.replaceChildren(
      heading,
      paragraph(item.description),
      paragraph('Итоговое блюдо: ' + item.feature),
      paragraph('Свободно мест: ' + item.remaining),
    )
  }

  function renderCatalog(): void {
    const search = query.value.trim().toLocaleLowerCase('ru')
    const visible =
  items?.filter(
    (item) =>
      (!filter.value || item.category === filter.value) &&
      (item.title.toLocaleLowerCase('ru').includes(search) ||
        item.description.toLocaleLowerCase('ru').includes(search)),
  ) ?? []
    const visibleIds = new Set(visible.map((item) => item.id))
    for (const [id, card] of cardNodes) if (!visibleIds.has(id)) card.remove()
    for (const item of visible) {
      let card = cardNodes.get(item.id)
      if (!card) {
        card = new ItemCard()
        cardNodes.set(item.id, card)
      }
      card.item = item
      if (!card.isConnected) {
        const next = visible
          .slice(visible.indexOf(item) + 1)
          .map((entry) => cardNodes.get(entry.id))
          .find((node) => node?.isConnected)
        cards.insertBefore(card, next ?? null)
      }
    }
    updateSelection()
    if (failedRefresh || refreshing) return
    catalogStatus.textContent = !items?.length
      ? 'В каталоге пока нет занятий.'
      : visible.length
        ? 'Найдено занятий: ' + visible.length
        : 'Найдено занятий: 0. Можно сбросить фильтры.'
  }

  function renderBookings(): void {
    list.replaceChildren()
    if (!bookings) return
    if (!failedRefresh && !refreshing)
      historyStatus.textContent = bookings.length ? '' : 'Заявок пока нет.'
    for (const booking of bookings) {
      const row = document.createElement('li')
      const title = items?.find((item) => item.id === booking.itemId)?.title || booking.itemId
      const heading = document.createElement('strong')
      heading.textContent = title
      const status = statusLabel(booking.status)
      row.append(heading, paragraph(booking.name + ' · мест: ' + booking.quantity + ' · ' + status))
      if (booking.comment) row.append(paragraph(booking.comment))
      if (booking.status === 'active') {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = 'Отменить заявку'
        button.disabled = busy || failedRefresh
        button.addEventListener('click', () => void cancel(booking.id))
        row.append(button)
      }
      list.append(row)
    }
  }

  async function refresh(): Promise<boolean> {
    if (refreshing) return false
    refreshing = true
    updateSelection()
    for (const button of list.querySelectorAll('button')) button.disabled = true
    catalogStatus.textContent = 'Загружаем занятия…'
    historyStatus.textContent = 'Загружаем заявки…'
    reload.hidden = true
    const [offers, orders] = await Promise.allSettled([getItems(), getBookings()])
    refreshing = false
    failedRefresh = offers.status === 'rejected' || orders.status === 'rejected'
    if (offers.status === 'fulfilled') {
      items = offers.value
      catalogStatus.textContent = 'Каталог загружен.'
    } else catalogStatus.textContent = 'Не удалось обновить каталог. ' + explain(offers.reason)
    if (orders.status === 'fulfilled') {
      bookings = orders.value
      historyStatus.textContent = bookings.length ? '' : 'Заявок пока нет.'
    } else historyStatus.textContent = 'Не удалось обновить заявки. ' + explain(orders.reason)
    reload.hidden = !failedRefresh
    renderCatalog()
    renderBookings()
    return !failedRefresh
  }

  function setBusy(value: boolean): void {
    busy = value
    fields.disabled = value
    updateSelection()
    for (const button of list.querySelectorAll('button')) button.disabled = value || failedRefresh
  }

  function synchronizeBooking(updated: Booking): void {
    const previous = bookings?.find((booking) => booking.id === updated.id)
    bookings = previous
      ? bookings?.map((booking) => (booking.id === updated.id ? updated : booking))
      : [updated, ...(bookings ?? [])]
  }

  async function cancel(id: string): Promise<void> {
    if (busy || failedRefresh || refreshing) return
    setBusy(true)
    historyStatus.textContent = 'Отменяем заявку…'
    try {
      synchronizeBooking(await cancelBooking(id))
      const loaded = await refresh()
      historyStatus.textContent = loaded
        ? 'Заявка отменена.'
        : 'Заявка отменена. Обновите данные, чтобы увидеть актуальный остаток.'
    } catch (error) {
      historyStatus.textContent = explain(error)
      if (!(error instanceof ApiError)) reload.hidden = false
    } finally {
      setBusy(false)
    }
  }

  cards.addEventListener('defense-select', (event) => {
    if (!(event instanceof CustomEvent) || typeof event.detail !== 'string' || busy) return
    if (!items?.some((item) => item.id === event.detail)) return
    selected = event.detail
    formMessage.textContent = ''
    updateSelection()
  })

  function filtersChanged(): void {
    const current = category(filter.value) ? filter.value : ''
    storage(
      () => saveFilters({ query: query.value, category: current }),
      'Не удалось сохранить фильтры этой вкладки.',
    )
    renderCatalog()
  }

  query.addEventListener('input', filtersChanged)
  filter.addEventListener('change', filtersChanged)
  required('reset').addEventListener('click', () => {
    query.value = ''
    filter.value = ''
    filtersChanged()
    query.focus()
  })
  reload.addEventListener('click', () => {
    if (!busy) void refresh()
  })
  required('save').addEventListener('click', () => {
    storage(() => {
      saveDraft({
        itemId: selected,
        name: name.value,
        email: email.value,
        quantity: quantity.value,
        comment: comment.value,
      })
      formMessage.textContent = 'Черновик сохранён. Места пока свободны для других участников.'
    }, 'Не удалось сохранить черновик.')
  })

  function clearErrors(): void {
    for (const field of [name, email, quantity, comment]) {
      field.removeAttribute('aria-invalid')
      required('error-' + field.name).textContent = ''
    }
  }

  required('clear').addEventListener('click', () => {
    form.reset()
    updateSelection();
    selected = ''
    clearErrors()
    updateSelection()
    formMessage.textContent = 'Форма очищена.'
    storage(clearDraft, 'Не удалось удалить сохранённый черновик.')
  })

  async function submitBooking(): Promise<void> {
    if (busy || refreshing || failedRefresh) return
    clearErrors()
    if (!items?.some((item) => item.id === selected)) {
      formMessage.textContent = 'Выберите мастер-класс.'
      return
    }
    const data = new FormData(form)
    const raw = {
      itemId: selected,
      name: data.get('name'),
      email: data.get('email'),
      quantity: parseQuantity(data.get('quantity')),
      comment: data.get('comment'),
    }
    const input = bookingInput(raw)
    if (!input) {
      const messages = [
        [name, !validName(raw.name), 'Введите имя длиной от 2 до 60 символов.'],
        [email, !validEmail(raw.email), 'Введите адрес в формате name@example.ru.'],
        [quantity, raw.quantity === undefined, 'Введите целое число от 1 до 5.'], //до 4
        [
          comment,
          typeof raw.comment !== 'string' || raw.comment.length > 200, //100
          'Используйте до 200 символов.',
        ],
      ] satisfies [HTMLInputElement | HTMLTextAreaElement, boolean, string][]
      for (const [field, invalid, message] of messages) {
        if (!invalid) continue
        required('error-' + field.name).textContent = message
        field.setAttribute('aria-invalid', 'true')
      }
      messages.find(([, invalid]) => invalid)?.[0].focus()
      formMessage.textContent = 'Проверьте выделенные поля.'
      return
    }
    setBusy(true)
    formMessage.textContent = 'Сохраняем заявку…'
    try {
      synchronizeBooking(await createBooking(input))
      form.reset()
      updateSelection();
      storage(clearDraft, 'Заявка сохранена, но удалить черновик не удалось.')
      const loaded = await refresh()
      formMessage.textContent = loaded
        ? 'Заявка сохранена.'
        : 'Заявка сохранена. Обновите данные, чтобы увидеть актуальный остаток.'
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) await refresh()
      if (!(error instanceof ApiError)) reload.hidden = false
      formMessage.textContent = explain(error)
    } finally {
      setBusy(false)
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void submitBooking()
  })
  // activeOnly.addEventListener('change', renderBookings)
  storage(() => {
    const saved = readFilters()
    query.value = saved.query
    filter.value = saved.category
  }, 'Не удалось восстановить фильтры. Можно задать их заново.')
  storage(() => {
    const draft = readDraft()
    if (!draft) return
    selected = draft.itemId
    name.value = draft.name
    email.value = draft.email
    quantity.value = draft.quantity
    comment.value = draft.comment
    formMessage.textContent = 'Черновик восстановлен. Сервер проверит наличие мест при отправке.'
  }, 'Не удалось восстановить черновик. Можно заполнить форму заново.')
  updateSelection()
  void refresh()
}
