export interface Event {
  id: string
  eventCode: string
  name: string
  venue: string
  category: string
  coverImage?: string | null
  dateTime: string
  ticketPrice: number
  availableSeats: number
}
