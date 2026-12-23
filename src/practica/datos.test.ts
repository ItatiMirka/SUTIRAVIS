import { describe, expect, it } from 'vitest'
import { practicables, rubrica, tecnicas } from '../content'
import { medir } from '../medicion/medidas'
import { contar, criteriosDe, practicaDeFoto, practicaDeVideo } from './datos'

describe('rúbrica de autoevaluación', () => {
  it('cada criterio apunta a técnicas y pasos que existen', () => {
    expect(new Set(rubrica.criterios.map((c) => c.id)).size).toBe(rubrica.criterios.length)
    for (const c of rubrica.criterios)
      for (const [t, paso] of Object.entries(c.pasos)) {
        const ficha = tecnicas.find((x) => x.id === t)
        expect(ficha, `${c.id} → ${t}`).toBeDefined()
        expect(ficha!.pasos.map((p) => p.id), `${c.id} → ${t}`).toContain(paso)
      }
  })

  it('cada técnica que se practica tiene entre 4 y 13 criterios, en el orden de sus pasos', () => {
    for (const t of practicables) {
      const pasos = t.pasos.map((p) => p.id)
      const cs = criteriosDe(rubrica.criterios, t.id, pasos)
      expect(cs.length, t.id).toBeGreaterThanOrEqual(4)
      expect(cs.length, t.id).toBeLessThanOrEqual(13)
      const orden = cs.map((c) => pasos.indexOf(c.pasos[t.id]))
      expect(orden).toEqual([...orden].sort((a, b) => a - b))
    }
  })

  it('«no se ve» no cuenta ni a favor ni en contra', () => {
    expect(contar(['si', 'no', 'no-se-ve', undefined, 'si'])).toEqual({ logrados: 2, evaluados: 3 })
  })

  it('el resumen guarda lo respondido y nunca un puntaje', () => {
    const t = tecnicas.find((x) => x.id === 'punto-simple')!
    const cs = criteriosDe(rubrica.criterios, t.id, t.pasos.map((p) => p.id))
    const p = practicaDeVideo({
      tecnica: t.id, inicio: new Date(0), duracionS: 61.4, criterios: cs,
      respuestas: { [cs[0].id]: 'si', [cs[1].id]: 'no', [cs[2].id]: 'no-se-ve' }, notas: '  ',
    })
    expect(p.criterios.map((c) => c.logrado).slice(0, 4)).toEqual([true, false, null, null])
    expect(p).toMatchObject({ puntaje: null, duracionS: 61, notas: null, errores: [cs[1].id], modo: 'grabacion' })
  })

  it('una foto con una sola puntada no inventa la separación', () => {
    const m = medir([{ x: 0, y: 25 }, { x: 80, y: 25 }], [{ a: { x: 40, y: 20 }, b: { x: 40, y: 30.5 } }])
    const p = practicaDeFoto('punto-simple', new Date(0), m)
    const v = Object.fromEntries(p.criterios.map((c) => [c.id, c.valor]))
    expect(v['separacion-media']).toBeNull()
    expect(v['separacion-variacion']).toBeNull()
    expect(v['borde-medio']).toBe(5.3)
    expect(v['borde-asimetria']).toBe(0.5)
  })
})
