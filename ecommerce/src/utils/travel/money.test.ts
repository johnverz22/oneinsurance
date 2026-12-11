import { describe, expect, it } from 'vitest'
import { formatPHP, fromCents, sumDecimalStrings, toCents } from './money'

describe('money helpers', () => {
  it('avoids 0.1 + 0.2 floating-point drift', () => {
    expect(sumDecimalStrings(['0.1', '0.2'])).toBe('0.30')
    expect(sumDecimalStrings(['390.00', '258.00'])).toBe('648.00')
  })

  it('rounds to 2 decimal places when converting to cents', () => {
    expect(toCents('19.995')).toBe(2000)
    expect(toCents(19.99)).toBe(1999)
    expect(fromCents(64800)).toBe('648.00')
  })

  it('rejects string inputs with commas or invalid characters', () => {
    expect(() => toCents('1,234.56')).toThrow()
    expect(() => toCents('')).toThrow()
    expect(() => toCents('abc')).toThrow()
  })

  it('formats PHP amounts', () => {
    expect(formatPHP('648.00')).toBe('PHP 648.00')
    expect(formatPHP(1234.5)).toBe('PHP 1,234.50')
  })
})
