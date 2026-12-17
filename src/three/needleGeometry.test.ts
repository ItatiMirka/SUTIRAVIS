import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CUERPOS, FORMAS, PUNTAS, UNIONES, type ParametrosAguja } from '../content/schema'
import { colocar, lineaCentral, medidasAguja, tramosDe } from './arco'
import { contornoEn, geometriaAguja, mallaAguja, radioPoligono } from './needleGeometry'

const base: ParametrosAguja = {
  forma: '3/8', largoMm: 24, diametroMm: 0.6, punta: 'cortante_reversa', cuerpo: 'redondo', union: 'engarzada',
}

describe('medidas', () => {
  it('1/2 círculo de 31,4 mm: radio 10 mm, cuerda 20 mm, flecha 10 mm', () => {
    const m = medidasAguja('1/2', Math.PI * 10)
    expect(m.radioMm).toBeCloseTo(10)
    expect(m.cuerdaMm).toBeCloseTo(20, 2)
    expect(m.flechaMm).toBeCloseTo(10, 1)
    expect(m.anguloGrados).toBeCloseTo(180)
  })

  it('3/8: ángulo de 135°', () => {
    expect(medidasAguja('3/8', 24).anguloGrados).toBeCloseTo(135)
  })

  it('recta: cuerda igual al largo y sin radio', () => {
    const m = medidasAguja('recta', 19)
    expect(m.cuerdaMm).toBeCloseTo(19)
    expect(m.radioMm).toBeNull()
    expect(m.flechaMm).toBeCloseTo(0)
  })

  it('a igual largo, más curvatura da una cuerda más corta', () => {
    const cuerdas = (['1/4', '3/8', '1/2', '5/8'] as const).map((f) => medidasAguja(f, 25).cuerdaMm)
    expect([...cuerdas].sort((a, b) => b - a)).toEqual(cuerdas)
  })

  it('el largo de la línea central coincide con el largo pedido', () => {
    for (const forma of FORMAS) {
      const p = lineaCentral(tramosDe(forma, 30), 600)
      let largo = 0
      for (let i = 1; i < p.length; i++) largo += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)
      expect(largo).toBeCloseTo(30, 1)
    }
  })
})

describe('colocación', () => {
  it('las curvas quedan con la cuerda horizontal y el lado convexo hacia arriba', () => {
    const tramos = tramosDe('1/2', 30)
    const p = colocar(lineaCentral(tramos, 100), tramos)
    expect(p[0].y).toBeCloseTo(p[100].y, 6)
    expect(p[50].y).toBeGreaterThan(p[0].y)
    expect(p[0].x).toBeLessThan(p[100].x)
  })
})

describe('malla', () => {
  it('no produce valores inválidos con ninguna combinación', () => {
    for (const forma of FORMAS)
      for (const punta of PUNTAS)
        for (const cuerpo of CUERPOS)
          for (const union of UNIONES) {
            const { posiciones } = mallaAguja(
              { ...base, forma, punta, cuerpo, union },
              { segmentosLargo: 30, segmentosContorno: 8 },
            )
            expect(posiciones.every(Number.isFinite)).toBe(true)
          }
  })

  it('la punta termina en un punto', () => {
    const nC = 12
    const { posiciones } = mallaAguja({ ...base, punta: 'conica' }, { segmentosLargo: 50, segmentosContorno: nC })
    const ultimo = posiciones.length / 3 - nC
    const xs = Array.from({ length: nC }, (_, j) => posiciones[(ultimo + j) * 3])
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1e-6)
  })

  it('las normales apuntan hacia afuera del alambre', () => {
    const p = { ...base, forma: '1/2' as const, largoMm: Math.PI * 10, punta: 'conica' as const }
    const nL = 60
    const nC = 16
    const g = geometriaAguja(p, { segmentosLargo: nL, segmentosContorno: nC })
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    const tramos = tramosDe(p.forma, p.largoMm)
    const linea = colocar(lineaCentral(tramos, nL), tramos)
    const i = 30
    for (const j of [0, 4, 8, 12]) {
      const k = i * nC + j
      const v = new Vector3().fromBufferAttribute(pos, k)
      const n = new Vector3().fromBufferAttribute(nor, k)
      const centro = new Vector3(linea[i].x, linea[i].y, 0)
      expect(n.dot(v.sub(centro).normalize())).toBeGreaterThan(0.9)
    }
  })

  it('el extremo de unión apunta en sentido contrario a la punta', () => {
    const { union } = mallaAguja({ ...base, forma: 'recta' }, { segmentosLargo: 10, segmentosContorno: 4 })
    expect(union.dx).toBeCloseTo(-1)
    expect(union.x).toBeLessThan(0)
  })
})

describe('secciones', () => {
  const r = 0.3
  const enPunta = 0.95
  const largo = (t: number, a: number, p: ParametrosAguja) => Math.hypot(...contornoEn(t, a, p, r))

  it('cuerpo redondo: mismo radio en todas las direcciones', () => {
    expect(largo(0.5, 0, base)).toBeCloseTo(largo(0.5, Math.PI / 2, base))
  })

  it('reversa: filo hacia la curvatura externa; convencional: hacia la interna', () => {
    const rev = { ...base, punta: 'cortante_reversa' as const }
    const conv = { ...base, punta: 'cortante_convencional' as const }
    expect(largo(enPunta, 0, rev)).toBeGreaterThan(largo(enPunta, Math.PI, rev))
    expect(largo(enPunta, Math.PI, conv)).toBeGreaterThan(largo(enPunta, 0, conv))
  })

  it('espatulada: más ancha hacia los costados que hacia arriba y abajo', () => {
    const esp = { ...base, punta: 'espatulada' as const }
    expect(largo(enPunta, Math.PI / 2, esp)).toBeGreaterThan(2 * largo(enPunta, 0, esp))
  })

  it('cuerpo aplanado: más angosto entre las caras planas', () => {
    const apl = { ...base, cuerpo: 'aplanado' as const }
    expect(largo(0.5, 0, apl)).toBeLessThan(largo(0.5, Math.PI / 2, apl))
  })

  it('la punta roma no termina afilada antes del final', () => {
    expect(largo(0.97, 0, { ...base, punta: 'roma' })).toBeGreaterThan(0.1)
  })

  it('radioPoligono: el rombo mide 1 en sus vértices y ~0,71 entre ellos', () => {
    expect(radioPoligono(0, 'rombo')).toBeCloseTo(1)
    expect(radioPoligono(Math.PI / 4, 'rombo')).toBeCloseTo(Math.SQRT1_2)
  })
})
