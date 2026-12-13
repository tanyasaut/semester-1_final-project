import type { Item } from '../models/types'

export const categories: Record<Item['category'], string> = {
  bread: 'Выпечка',
  main: 'Основные блюда',
  dessert: 'Десерты',
}

export class ItemCard extends HTMLElement {
  private itemId = ''
  private readonly category = document.createElement('p')
  private readonly heading = document.createElement('h3')
  private readonly feature = document.createElement('p')
  private readonly capacity = document.createElement('p')
  private readonly button = document.createElement('button')

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = `
      :host { display: block; }
      article { box-sizing: border-box; display: flex; flex-direction: column; height: 100%; padding: 1.1rem; border-top: 2px solid var(--border); background: var(--surface); }
      :host([selected]) article { border-color: var(--accent); background: #edf0e8; }
      p { margin: 0 0 .55rem; line-height: 1.45; }
      p:first-child { font-size: .8rem; font-weight: 600; color: var(--accent); }
      h3 { font: 400 1.5rem/1.15 Georgia, serif; margin: 0 0 .6rem; }
      p:last-of-type { margin: auto 0 .7rem; padding-top: .6rem; font-size: .9rem; }
      button { align-self: start; font: inherit; padding: .5rem .85rem; color: var(--accent); background: transparent; border: 1px solid var(--accent); border-radius: .2rem; cursor: pointer; }
      button:hover, button[aria-pressed="true"] { background: var(--accent); color: white; }
      button:focus-visible { outline: 3px solid #335c43; outline-offset: 3px; }
    `
    const article = document.createElement('article')
    this.button.type = 'button'
    article.append(this.category, this.heading, this.feature, this.capacity, this.button)
    root.append(style, article)
  }

  set item(item: Item) {
    this.itemId = item.id
    this.category.textContent = categories[item.category]
    this.heading.textContent = item.title
    this.feature.textContent = item.feature
    this.capacity.textContent = 'Свободно мест: ' + item.remaining
    this.button.textContent = 'Выбрать'
    this.button.setAttribute('aria-label', 'Выбрать: ' + item.title)
  }

  set selected(value: boolean) {
    this.toggleAttribute('selected', value)
    this.button.setAttribute('aria-pressed', String(value))
  }

  private readonly select = () => {
    if (this.itemId)
      this.dispatchEvent(
        new CustomEvent('studio-select', {
          detail: this.itemId,
          bubbles: true,
          composed: true,
        }),
      )
  }

  connectedCallback(): void {
    this.button.addEventListener('click', this.select)
  }
  disconnectedCallback(): void {
    this.button.removeEventListener('click', this.select)
  }
}

customElements.define('studio-item', ItemCard)
