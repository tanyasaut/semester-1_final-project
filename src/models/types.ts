export interface Item {
  id: string
  title: string
  category: 'bread' | 'main' | 'dessert'
  description: string
  feature: string
  capacity: number
  remaining: number
}

export interface BookingInput {
  itemId: string
  name: string
  email: string
  quantity: number
  comment: string
}

export interface Booking extends BookingInput {
  id: string
  status: 'active' | 'cancelled'
  createdAt: string
}
