import { describe, expect, it } from 'vitest'
import { detectarTarjeta, PPM, rectificarVentana, type Imagen } from './detectar'
import { ajustarHomografia, aplicar, type Homografia, type Punto } from './geometria'
import { celdasBlancas, ORIGENES, TARJETA } from './marcador'
import { medir, ordenar, type Puntada } from './medidas'
import { proponerPuntadas } from './proponer'
import { aCSV, coincide, leerMm, medidasPorComparar, resumirValidacion, type Prueba } from './validacion'

const HERIDA: Punto[] = [{ x: 10, y: 25 }, { x: 70, y: 25 }]
const PUNTADAS: Puntada[] = [
  { a: { x: 18, y: 20 }, b: { x: 18, y: 30 } },
  { a: { x: 24, y: 20 }, b: { x: 24, y: 31 } },
  { a: { x: 31, y: 21 }, b: { x: 30, y: 29 } },
  { a: { x: 40, y: 20 }, b: { x: 40, y: 30 } },
]

const PIEL = [226, 190, 165]
const HILO = [30, 50, 110]
const BLANCAS = [0, 1, 2, 3].map((id) => new Set(celdasBlancas(id).map((c) => c.y * 6 + c.x)))

/** Color de la escena en un punto de la tarjeta (mm): papel, marcas, piel, herida e hilos. */
function escena(p: Punto, puntadas: Puntada[]): number[] {
  const { ventana: v, marca } = TARJETA
  const w = { x: p.x - v.x, y: p.y - v.y }
  if (p.x < 0 || p.y < 0 || p.x > TARJETA.ancho || p.y > TARJETA.alto) return [90, 110, 100]
  if (w.x > 0 && w.y > 0 && w.x < v.ancho && w.y < v.alto) {
    for (const { a, b } of puntadas) {
      const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
      const t = Math.min(1, Math.max(0, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2))
      if (Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)) < 0.2) return HILO
    }
    if (Math.abs(w.y - 25) < 0.3 && w.x > 10 && w.x < 70) return [150, 90, 80]
    return PIEL
  }
  for (let id = 0; id < 4; id++) {
    const cx = ((p.x - ORIGENES[id].x) / marca) * 6
    const cy = ((p.y - ORIGENES[id].y) / marca) * 6
    if (cx < 0 || cy < 0 || cx >= 6 || cy >= 6) continue
    return BLANCAS[id].has(Math.floor(cy) * 6 + Math.floor(cx)) ? [240, 240, 240] : [25, 25, 25]
  }
  return [240, 240, 240]
}

/** «Fotografía» la escena: `esquinas` son las de la tarjeta en la foto. */
function fotografiar(esquinas: Punto[], ancho: number, alto: number, desenfoque = 0.8, puntadas = PUNTADAS): Imagen {
  const { ancho: tw, alto: th } = TARJETA
  const H = ajustarHomografia(esquinas, [{ x: 0, y: 0 }, { x: tw, y: 0 }, { x: tw, y: th }, { x: 0, y: th }]) as Homografia
  const data = new Uint8ClampedArray(ancho * alto * 4)
  const N = 2
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const s = [0, 0, 0]
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = escena(aplicar(H, { x: x + (i - (N - 1) / 2) * desenfoque, y: y + (j - (N - 1) / 2) * desenfoque }), puntadas)
          for (let k = 0; k < 3; k++) s[k] += c[k]
        }
      const o = (y * ancho + x) * 4
      for (let k = 0; k < 3; k++) data[o + k] = s[k] / (N * N)
      data[o + 3] = 255
    }
  return { width: ancho, height: alto, data }
}

/** Mueve la cámara `largo` píxeles hacia el costado y hacia abajo mientras se toma la foto. */
function mover(foto: Imagen, largo: number): Imagen {
  const data = new Uint8ClampedArray(foto.data.length)
  for (let y = 0; y < foto.height; y++)
    for (let x = 0; x < foto.width; x++)
      for (let k = 0; k < 4; k++) {
        let s = 0
        for (let i = 0; i < largo; i++) s += foto.data[(Math.min(foto.height - 1, y + i) * foto.width + Math.min(foto.width - 1, x + i)) * 4 + k]
        data[(y * foto.width + x) * 4 + k] = s / largo
      }
  return { ...foto, data }
}

const INCLINADA: Punto[] = [{ x: 95, y: 80 }, { x: 1110, y: 60 }, { x: 1145, y: 830 }, { x: 60, y: 850 }]

describe('medidas a partir de los puntos', () => {
  it('da separación, distancia al borde e inclinación', () => {
    const m = medir(HERIDA, PUNTADAS)
    expect(m.puntadas.map((p) => p.bordeA)).toEqual([5, 5, 4, 5])
    expect(m.puntadas.map((p) => p.bordeB)).toEqual([5, 6, 4, 5])
    expect(m.separaciones.map((s) => +s.toFixed(2))).toEqual([6, 6.5, 9.5])
    expect(m.puntadas[2].inclinacion).toBeCloseTo(7.13, 1)
    expect(m.asimetriaMedia).toBeCloseTo(0.25)
  })

  it('da lo mismo con la herida girada, dibujada al revés y las puntadas desordenadas', () => {
    const g = (p: Punto): Punto => ({ x: 5 + p.x * Math.cos(0.4) - p.y * Math.sin(0.4), y: 3 + p.x * Math.sin(0.4) + p.y * Math.cos(0.4) })
    const m = medir(HERIDA.map(g), [...PUNTADAS].reverse().map((p) => ({ a: g(p.b), b: g(p.a) })))
    const r = medir(HERIDA, PUNTADAS)
    m.separaciones.forEach((s, i) => expect(s).toBeCloseTo(r.separaciones[i], 6))
    m.puntadas.forEach((p, i) => expect(p.bordeA).toBeCloseTo(r.puntadas[i].bordeA, 6))
  })

  it('corrige una impresión reducida', () => {
    expect(medir(HERIDA, PUNTADAS, 0.95).separaciones[0]).toBeCloseTo(5.7)
  })

  it('ignora una puntada que no cruza la herida', () => {
    expect(medir(HERIDA, [...PUNTADAS, { a: { x: 50, y: 10 }, b: { x: 50, y: 20 } }]).puntadas).toHaveLength(4)
  })

  it('sigue una herida quebrada', () => {
    const m = medir([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }], [
      { a: { x: 20, y: -4 }, b: { x: 20, y: 4 } },
      { a: { x: 34, y: 10 }, b: { x: 26, y: 10 } },
    ])
    expect(m.separaciones[0]).toBeCloseTo(20)
    expect(m.puntadas[1].inclinacion).toBeCloseTo(0)
  })
})

describe('foto con la tarjeta', () => {
  it('encuentra la tarjeta en una foto en perspectiva, propone las puntadas y mide con menos de 0,5 mm de error', () => {
    const foto = fotografiar(INCLINADA, 1200, 900)
    const d = detectarTarjeta(foto)
    expect(d.ok).toBe(true)
    if (!d.ok) return
    expect(d.calidad.errorMm).toBeLessThan(0.1)
    const vista = rectificarVentana(foto, d.aFoto)
    const propuesta = ordenar(HERIDA, proponerPuntadas(vista, PPM, HERIDA))
    expect(propuesta).toHaveLength(PUNTADAS.length)
    const real = medir(HERIDA, PUNTADAS)
    const m = medir(HERIDA, propuesta)
    m.separaciones.forEach((s, i) => expect(Math.abs(s - real.separaciones[i])).toBeLessThan(0.5))
    m.puntadas.forEach((p, i) => {
      expect(Math.abs(p.bordeA - real.puntadas[i].bordeA)).toBeLessThan(0.5)
      expect(Math.abs(p.bordeB - real.puntadas[i].bordeB)).toBeLessThan(0.5)
    })
  })

  it('reconoce la tarjeta con la foto girada un cuarto de vuelta', () => {
    const girada = [{ x: 850, y: 60 }, { x: 850, y: 1140 }, { x: 40, y: 1140 }, { x: 40, y: 60 }]
    const d = detectarTarjeta(fotografiar(girada, 900, 1200))
    expect(d.ok).toBe(true)
    if (d.ok) expect(aplicar(d.aFoto, { x: 0, y: 0 }).x).toBeCloseTo(850, 0)
  })

  it('no propone puntadas en una herida sin suturar', () => {
    const foto = fotografiar(INCLINADA, 1200, 900, 0.8, [])
    const d = detectarTarjeta(foto)
    expect(d.ok && proponerPuntadas(rectificarVentana(foto, d.aFoto), PPM, HERIDA)).toEqual([])
  })

  it('dice por qué no se puede medir', () => {
    const motivo = (i: Imagen) => {
      const d = detectarTarjeta(i)
      return d.ok ? 'ok' : d.motivo
    }
    const vacia = { width: 400, height: 300, data: new Uint8ClampedArray(400 * 300 * 4).fill(200) }
    expect(motivo(vacia)).toBe('sin-marcas')

    const tapada = fotografiar(INCLINADA, 1200, 900)
    for (let y = 700; y < 900; y++) for (let x = 0; x < 300; x++) tapada.data.set([200, 170, 150, 255], (y * 1200 + x) * 4)
    expect(motivo(tapada)).toBe('faltan-marcas')

    expect(motivo(fotografiar([{ x: 100, y: 100 }, { x: 700, y: 100 }, { x: 700, y: 550 }, { x: 100, y: 550 }], 800, 650))).toBe('lejos')
    expect(motivo(fotografiar([{ x: 250, y: 200 }, { x: 950, y: 200 }, { x: 1150, y: 650 }, { x: 50, y: 650 }], 1200, 900))).toBe('inclinada')
    expect(motivo(mover(fotografiar(INCLINADA, 1200, 900), 11))).toBe('movida')
  })
})

describe('validación contra la regla', () => {
  const m = medir(HERIDA, PUNTADAS)
  const prueba = (dif: number): Prueba => ({
    id: String(dif), fecha: '2026-12-22', tecnica: 'punto-simple',
    comparaciones: medidasPorComparar(m).map((c) => ({ ...c, regla: c.app - dif })),
  })

  it('pide cada separación y las dos distancias de cada puntada', () => {
    expect(medidasPorComparar(m).map((c) => c.donde)).toEqual([
      '1-2', '2-3', '3-4', '1 arriba', '1 abajo', '2 arriba', '2 abajo', '3 arriba', '3 abajo', '4 arriba', '4 abajo',
    ])
  })

  it('una sutura coincide hasta 1 mm de diferencia', () => {
    expect(coincide(prueba(1))).toBe(true)
    expect(coincide(prueba(1.1))).toBe(false)
    const r = resumirValidacion([prueba(0.5), prueba(-0.5)], 'borde')!
    expect(r.sesgo).toBeCloseTo(0)
    expect(r.error).toBeCloseTo(0.5)
    expect(resumirValidacion([], 'borde')).toBeNull()
  })

  it('lee números con coma y rechaza lo que no es una medida', () => {
    expect(leerMm(' 5,5 ')).toBe(5.5)
    expect(leerMm('')).toBeNull()
    expect(leerMm('cinco')).toBeNull()
    expect(leerMm('-2')).toBeNull()
  })

  it('exporta una fila por medida', () => {
    const filas = aCSV([prueba(0.5)]).split('\r\n')
    expect(filas).toHaveLength(12)
    expect(filas[1]).toBe('1;2026-12-22;punto-simple;separacion;1-2;6,00;5,50;0,50')
  })
})
