import { describe, it, expect } from 'vitest'
import { numeroWhatsapp, linkWhatsapp } from '../whatsapp'

describe('numeroWhatsapp', () => {
  it('agrega 549 a un número local', () => {
    expect(numeroWhatsapp('3875039650')).toBe('5493875039650')
    expect(numeroWhatsapp('0387 503-9650')).toBe('5493875039650')
  })
  it('respeta un número que ya trae código de país', () => {
    expect(numeroWhatsapp('+54 9 387 503 9650')).toBe('5493875039650')
    expect(numeroWhatsapp('54 387 503 9650')).toBe('5493875039650')
  })
  it('devuelve vacío sin número', () => {
    expect(numeroWhatsapp('')).toBe('')
    expect(numeroWhatsapp(null)).toBe('')
    expect(linkWhatsapp('', 'hola')).toBe('')
  })
  it('codifica el mensaje', () => {
    expect(linkWhatsapp('3875039650', 'Hola! ¿Sigue?')).toBe('https://wa.me/5493875039650?text=Hola!%20%C2%BFSigue%3F')
  })
})
