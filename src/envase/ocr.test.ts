import { describe, expect, it } from 'vitest'
import { buscarRenglones, crearAlfabeto, descifrar, direccionComun, orientar, rectanguloMinimo } from './ocr'

const cerca = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

describe('geometría del lector de texto', () => {
  it('encuentra un renglón girado con su ángulo y su tamaño', () => {
    const ang = 0.3, W = 200, H = 160
    const mapa = new Float32Array(W * H)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - 100, dy = y - 80
        if (Math.abs(dx * Math.cos(ang) + dy * Math.sin(ang)) < 50 && Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang)) < 6) mapa[y * W + x] = 0.9
      }
    }
    const [r, ...resto] = buscarRenglones(mapa, W, H, { data: new Uint8ClampedArray(0), width: W * 2, height: H * 2 })
    expect(resto).toEqual([])
    expect(Math.min(cerca(r.angulo, ang), cerca(r.angulo, ang + Math.PI))).toBeLessThan(0.05)
    expect(r.cx).toBeCloseTo(201, -1)
    expect(r.ancho).toBeGreaterThan(200)
    expect(r.ancho / r.alto).toBeGreaterThan(3.5)
  })

  it('ignora manchas pequeñas o dudosas', () => {
    const mapa = new Float32Array(100 * 100)
    mapa[5050] = 0.9
    for (let x = 20; x < 60; x++) for (let y = 20; y < 26; y++) mapa[y * 100 + x] = 0.4
    expect(buscarRenglones(mapa, 100, 100, { data: new Uint8ClampedArray(0), width: 100, height: 100 })).toEqual([])
  })

  it('orienta los renglones cortos como los largos', () => {
    const largo = (angulo: number) => ({ cx: 0, cy: 0, ancho: 100, alto: 10, angulo })
    const d = direccionComun([largo(1.5), largo(1.6), largo(1.55 + Math.PI)])
    expect(Math.min(cerca(d, 1.55), cerca(d, 1.55 + Math.PI))).toBeLessThan(0.05)
    const corto = orientar({ cx: 0, cy: 0, ancho: 12, alto: 10, angulo: 0 }, Math.PI / 2)
    expect(corto).toMatchObject({ ancho: 10, alto: 12 })
    expect(corto.angulo).toBeCloseTo(Math.PI / 2)
  })

  it('un solo punto no rompe el rectángulo', () => {
    expect(rectanguloMinimo([[3, 4]])).toMatchObject({ cx: 3, cy: 4 })
  })

  it('descifra quitando repeticiones y caracteres que no van en un envase', () => {
    const a = crearAlfabeto('A\nB\n中\n')
    expect(a.caracteres).toEqual(['', 'A', 'B', '中', ' '])
    const pasos = [1, 1, 0, 1, 3, 2].map((k) => a.caracteres.map((_, i) => (i === k ? 0.9 : 0.02)))
    const r = descifrar(new Float32Array(pasos.flat()), 6, 5, a)
    expect(r.texto).toBe('AAB')
    expect(r.confianza).toBeCloseTo(0.9)
  })
})
