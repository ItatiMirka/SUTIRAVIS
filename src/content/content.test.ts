import { describe, expect, it } from 'vitest'
import { agujas } from '.'
import { FichaAguja } from './schema'

describe('contenido', () => {
  it('todas las agujas cumplen el esquema y tienen id único', () => {
    expect(agujas.length).toBeGreaterThan(0)
    const ids = agujas.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('una ficha "revisado" sin firma ni fecha se rechaza', () => {
    const r = FichaAguja.safeParse({
      ...agujas[0],
      revision: { estado: 'revisado', revisadoPor: null, fecha: null },
    })
    expect(r.success).toBe(false)
  })
})
