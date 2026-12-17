import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { FRACCIONES, PUNTAS, type ParametrosAguja } from '../content/schema'
import { geometriaAguja, mallaAguja, medidasArco, radioPolar, seccionEn } from './needleGeometry'

const base: ParametrosAguja = { fraccion: '3/8', cuerdaMm: 19, diametroMm: 0.6, punta: 'cortante_reversa' }

describe('medidasArco', () => {
  it('1/2 círculo: el radio es la mitad de la cuerda', () => {
    const m = medidasArco('1/2', 20)
    expect(m.radioMm).toBeCloseTo(10)
    expect(m.longitudArcoMm).toBeCloseTo(Math.PI * 10)
    expect(m.flechaMm).toBeCloseTo(10)
  })

  it('3/8 de 19 mm: ángulo de 135° y radio ≈ 10,28 mm', () => {
    const m = medidasArco('3/8', 19)
    expect((m.anguloRad * 180) / Math.PI).toBeCloseTo(135)
    expect(m.radioMm).toBeCloseTo(10.283, 2)
  })

  it('a igual cuerda, más curvatura da una aguja más larga', () => {
    const largos = FRACCIONES.map((f) => medidasArco(f, 20).longitudArcoMm)
    expect([...largos].sort((a, b) => a - b)).toEqual(largos)
  })
})

describe('mallaAguja', () => {
  it('los extremos de la línea central coinciden con la cuerda', () => {
    const { posiciones } = mallaAguja({ ...base, punta: 'conica' }, { segmentosLargo: 100, segmentosContorno: 12 })
    // El último anillo (punta) se reduce a un punto: debe estar en (+cuerda/2, 0).
    const ultimo = posiciones.length - 3
    expect(posiciones[ultimo]).toBeCloseTo(base.cuerdaMm / 2, 3)
    expect(posiciones[ultimo + 1]).toBeCloseTo(0, 3)
  })

  it('no produce valores inválidos con ninguna combinación', () => {
    for (const fraccion of FRACCIONES) {
      for (const punta of PUNTAS) {
        const { posiciones } = mallaAguja({ ...base, fraccion, punta }, { segmentosLargo: 40, segmentosContorno: 12 })
        expect(posiciones.every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('las normales apuntan hacia afuera del alambre', () => {
    const g = geometriaAguja({ ...base, punta: 'conica' }, { segmentosLargo: 60, segmentosContorno: 16 })
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    const { radioMm, anguloRad } = medidasArco(base.fraccion, base.cuerdaMm)
    const yCuerda = radioMm * Math.cos(anguloRad / 2)
    // Vértice a mitad de la aguja: comparar con el centro del alambre.
    const i = 30 * 16 + 3
    const p = new Vector3().fromBufferAttribute(pos, i)
    const n = new Vector3().fromBufferAttribute(nor, i)
    const centroArco = new Vector3(0, -yCuerda, 0)
    const enPlano = new Vector3(p.x, p.y, 0).sub(centroArco).setLength(radioMm).add(centroArco)
    const haciaAfuera = p.clone().sub(enPlano).normalize()
    expect(n.dot(haciaAfuera)).toBeGreaterThan(0.9)
  })
})

describe('sección de la punta', () => {
  it('cuerpo redondo; punta cortante triangular', () => {
    expect(seccionEn(0.5, 'cortante_reversa', 0.3).triangulo).toBe(0)
    expect(seccionEn(0.95, 'cortante_reversa', 0.3).triangulo).toBe(1)
    expect(seccionEn(0.95, 'conica', 0.3).triangulo).toBe(0)
  })

  it('reversa: filo en la curvatura externa; convencional: en la interna', () => {
    const rev = seccionEn(0.95, 'cortante_reversa', 0.3)
    const conv = seccionEn(0.95, 'cortante_convencional', 0.3)
    // a = 0 apunta hacia afuera de la curva; el vértice es donde el radio es máximo.
    expect(radioPolar(0, rev)).toBeGreaterThan(radioPolar(Math.PI, rev))
    expect(radioPolar(Math.PI, conv)).toBeGreaterThan(radioPolar(0, conv))
  })

  it('la punta roma no termina afilada antes del final', () => {
    expect(seccionEn(0.9, 'roma', 0.3).radio).toBeGreaterThan(0.1)
  })
})
