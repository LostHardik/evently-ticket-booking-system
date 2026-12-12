import { describe, expect, it } from 'vitest'
import { validateEvent, type EventFormValues } from './eventValidation'

const valid: EventFormValues = { name: 'Jazz', eventCode: 'JAZZ-1', category: 'Music', venue: 'Hall', date: '2028-06-02', time: '18:30', ticketPrice: '0.29', availableSeats: '0' }

describe('administrator event validation', () => {
  it('rejects invalid calendar dates and accepts exact UTC conversion', () => {
    expect(validateEvent({ ...valid, date: '2028-02-30' }, true).errors.date).toMatch(/valid date/i)
    expect(validateEvent(valid, true).input).toMatchObject({ dateTime: '2028-06-02T18:30:00.000Z' })
  })

  it('rejects prices with fractions of a paise or unsafe values', () => {
    expect(validateEvent({ ...valid, ticketPrice: '0.001' }, true).errors.ticketPrice).toMatch(/non-negative/i)
    expect(validateEvent({ ...valid, ticketPrice: '9007199254740992' }, true).errors.ticketPrice).toMatch(/non-negative/i)
    expect(validateEvent(valid, true).input).toMatchObject({ ticketPrice: 0.29 })
  })

  it('requires non-negative safe integer initial inventory, but omits it from updates', () => {
    expect(validateEvent({ ...valid, availableSeats: '' }, true).errors.availableSeats).toBe('Required')
    expect(validateEvent({ ...valid, availableSeats: '-1' }, true).errors.availableSeats).toMatch(/non-negative whole number/i)
    expect(validateEvent({ ...valid, availableSeats: '1.5' }, true).errors.availableSeats).toMatch(/non-negative whole number/i)
    expect(validateEvent(valid, false).input).not.toHaveProperty('availableSeats')
  })
})
