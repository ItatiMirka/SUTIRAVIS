import { describe, expect, it } from 'vitest'
import { Box3 } from 'three'
import { geometriaHilo } from './hiloGeometry'

describe('geometría del hilo', () => {
  for (const e of ['monofilamento', 'trenzado', 'torcido'] as const) {
    it(`${e}: respeta el largo y no supera el diámetro`, () => {
      const g = geometriaHilo(e, 1, 10)
      const caja = new Box3().setFromBufferAttribute(g.getAttribute('position') as never)
      // Las hebras inclinadas asoman un poco por los extremos.
      expect(caja.max.x - caja.min.x).toBeGreaterThan(9.9)
      expect(caja.max.x - caja.min.x).toBeLessThan(10.3)
      expect(caja.max.y - caja.min.y).toBeLessThanOrEqual(1.001)
      expect(caja.max.y - caja.min.y).toBeGreaterThan(0.8)
      g.dispose()
    })
  }
})
