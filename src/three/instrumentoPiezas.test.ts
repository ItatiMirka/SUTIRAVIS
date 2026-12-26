import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { barra, barrido, CUADRADA } from './instrumentoPiezas'

/** Volumen con signo: es negativo si las caras miran hacia adentro (la pieza se vería hueca). */
function volumen(g: BufferGeometry): number {
  const p = g.attributes.position
  const v = (i: number) => {
    const k = g.index!.getX(i)
    return [p.getX(k), p.getY(k), p.getZ(k)]
  }
  let total = 0
  for (let i = 0; i < g.index!.count; i += 3) {
    const [a, b, c] = [v(i), v(i + 1), v(i + 2)]
    total += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
  }
  return total
}

describe('piezas del instrumental', () => {
  it('las caras miran hacia afuera', () => {
    // Una barra de 2 × 2 × 10 mm con los cantos matados: algo menos de 40 mm³.
    for (const g of [
      barrido(5, (s) => [s * 10, 0], () => 2, () => 2),
      barra([[0, 0, 0], [10, 0, 0]], () => [1, 1], { perfil: CUADRADA, aristas: true }),
    ]) {
      expect(volumen(g)).toBeGreaterThan(36)
      expect(volumen(g)).toBeLessThan(40)
    }
  })
})
