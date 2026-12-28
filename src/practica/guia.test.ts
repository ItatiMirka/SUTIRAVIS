import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { tecnicas } from '../content'
import { animacion } from '../nudos/guiones'
import { articular, matrizMano, posicion, type Lado } from '../nudos/mano'
import { evaluar } from '../nudos/motor'
import { guiaDe } from './guiaDosManos'
import { asignarLados, type ManoVista, type Punto } from './rasgos'
import { Seguidor } from './seguidor'

// La guía se prueba con las manos de la propia animación, vistas por una cámara
// puesta donde se le pide a la persona: quien imita bien la animación tiene que
// poder recorrerla entera, y quien se equivoca tiene que recibir el aviso.

const dedo = (n: string) => ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((x) => `${n}-finger-${x}`)
const PUNTOS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap(dedo)]

const a = animacion('mano-dos-manos')
const hitos = guiaDe('mano-dos-manos', false)!

const camara = (x: number, y: number, z: number) => {
  const c = new PerspectiveCamera(35, 16 / 9, 0.5, 2000)
  c.position.set(x, y, z)
  c.lookAt(0, 17, 0)
  c.updateMatrixWorld()
  return c
}
const ENFRENTE = camara(0, 62, -60)
const DESDE_ATRAS = camara(0, 75, 45)

/** Lo que vería el detector en el segundo t. */
function vistas(t: number, c = ENFRENTE, espejo = false): ManoVista[] {
  const { manos } = evaluar(a, t)
  return (['izq', 'der'] as const).map((lado): ManoVista => {
    const art = articular(manos![lado].gesto)
    const m = matrizMano(manos![lado], lado)
    const puntos = PUNTOS.map((n): Punto => {
      const v: Vector3 = posicion(n).applyMatrix4(art[n]).applyMatrix4(m).project(c)
      return { x: (((espejo ? -v.x : v.x) + 1) / 2) * (16 / 9), y: (1 - v.y) / 2 }
    })
    const visto: Lado = espejo ? (lado === 'izq' ? 'der' : 'izq') : lado
    return { puntos, lado: visto, seguridad: 0.95 }
  })
}

const paso = (id: string) => a.pasos.find((p) => p.id === id)!
const CUADRO = 100

/** Pasa la animación por la guía entre dos segundos, a la velocidad dada. Devuelve la hora final. */
function recorrer(s: Seguidor, t0: number, t1: number, o: { ahora?: number; velocidad?: number; ver?: (t: number) => ManoVista[] } = {}) {
  let ahora = o.ahora ?? 0
  for (let t = t0; t <= t1; t += (CUADRO / 1000) * (o.velocidad ?? 0.5)) {
    s.ver((o.ver ?? vistas)(t), ahora)
    ahora += CUADRO
  }
  return ahora
}
/** Una postura quieta durante `ms`. */
function quieta(s: Seguidor, t: number, ms: number, ahora: number, ver: (t: number) => ManoVista[] = vistas) {
  for (let k = 0; k < ms; k += CUADRO) s.ver(ver(t), ahora + k)
  return ahora + ms
}

describe('guía con cámara del nudo a dos manos', () => {
  it('usa pasos que existen en la ficha y en la animación, en orden', () => {
    const ids = tecnicas.find((t) => t.id === 'mano-dos-manos')!.pasos.map((p) => p.id)
    const orden = hitos.map((h) => ids.indexOf(h.paso))
    expect(orden).not.toContain(-1)
    expect([...orden].sort((x, y) => x - y)).toEqual(orden)
    for (const h of hitos) {
      expect(h.tramo[0]).toBeGreaterThanOrEqual(0)
      expect(h.tramo[1]).toBeLessThanOrEqual(1)
      expect(h.tramo[0]).toBeLessThan(h.tramo[1])
    }
  })

  it.each([
    ['enfrente', ENFRENTE, 0.5],
    ['enfrente, a velocidad normal', ENFRENTE, 1],
    ['enfrente, más baja', camara(0, 45, -80), 0.5],
    ['enfrente, casi desde arriba', camara(0, 85, -30), 0.5],
    ['enfrente y corrida a un costado', camara(28, 58, -58), 0.5],
  ])('reconoce el nudo completo de la animación con la cámara %s', (_, c, velocidad) => {
    const s = new Seguidor(hitos)
    recorrer(s, 0, paso('resultado').inicio, { velocidad, ver: (t) => vistas(t, c) })
    const sinVer = hitos.filter((_, k) => s.estado.resultados[k] === 'sin-ver' || s.estado.resultados[k] === null).map((h) => h.id)
    expect({ i: hitos[s.estado.i].id, terminada: s.estado.terminada, sinVer }).toEqual({ i: 'l3-ajusta', terminada: true, sinVer: [] })
  })

  it('pide poner la cámara enfrente si mira desde el lado de quien anuda', () => {
    const s = new Seguidor(hitos)
    recorrer(s, 0, 20, { ver: (t) => vistas(t, DESDE_ATRAS) })
    expect(s.estado.i).toBe(0)
    expect(s.estado.aviso?.texto).toMatch(/frente a ti/)
  })

  it('no corrige de más a quien sigue la animación sin pararse', () => {
    const s = new Seguidor(hitos)
    recorrer(s, 0, paso('resultado').inicio, { velocidad: 1 })
    expect(s.estado.correcciones.flat()).toEqual([])
  })

  it('sirve igual para quien sutura con la izquierda', () => {
    const zurda = guiaDe('mano-dos-manos', true)!
    const s = new Seguidor(zurda, true)
    recorrer(s, 0, paso('resultado').inicio, { ver: (t) => vistas(t, ENFRENTE, true) })
    expect(s.estado.terminada).toBe(true)
    expect(zurda[0].indicacion).toBe('Toma el cabo corto con la izquierda y guarda el largo en el puño derecho.')
  })

  it('el momento que muestra la animación en cada parte es el que se está pidiendo', () => {
    // Al final del tramo de cada momento, la animación ya cumplió ese momento.
    for (const [k, h] of hitos.entries()) {
      const p = paso(h.paso)
      const s = new Seguidor(hitos)
      let ahora = quieta(s, 1, 1500, 0)
      s.ir(k, ahora)
      const [x, y] = h.tramo.map((f) => p.inicio + (p.fin - p.inicio) * f)
      ahora = recorrer(s, x, y, { ahora })
      expect(s.estado.i > k || s.estado.terminada, h.id).toBe(true)
    }
  })

  it('si la segunda lazada se ajusta como la primera, avisa del nudo de abuela y no avanza', () => {
    const s = new Seguidor(hitos)
    let ahora = recorrer(s, 0, paso('lazada-2-ajustar').inicio)
    expect(hitos[s.estado.i].id).toBe('l2-ajusta')
    // El mismo tirón que en la primera.
    ahora = recorrer(s, paso('lazada-1-ajustar').inicio, paso('lazada-1-ajustar').fin - 0.1, { ahora })
    expect(hitos[s.estado.i].id).toBe('l2-ajusta')
    expect(s.estado.aviso?.texto).toMatch(/nudo de abuela/)
    recorrer(s, paso('lazada-2-ajustar').inicio, paso('lazada-2-ajustar').fin, { ahora })
    expect(s.estado.resultados[hitos.findIndex((h) => h.id === 'l2-ajusta')]).toBe('corregido')
  })

  it('dice qué falta si la postura se queda quieta, y ofrece seguir', () => {
    const s = new Seguidor(hitos)
    let ahora = quieta(s, 1, 1500, 0)
    expect(hitos[s.estado.i].id).toBe('l1-entra')
    ahora = quieta(s, 1, 1000, ahora)
    expect(s.estado.aviso).toBeNull()
    ahora = quieta(s, 1, 3000, ahora)
    expect(s.estado.aviso?.texto).toBe('Acerca más las manos.')
    expect(s.estado.trabada).toBe(false)
    ahora = quieta(s, 1, 13000, ahora)
    expect(s.estado.trabada).toBe(true)
    s.seguir(ahora)
    expect(hitos[s.estado.i].id).toBe('l1-cruza')
    expect(s.estado.resultados.slice(0, 2)).toEqual(['bien', 'sin-ver'])
  })

  it('avisa qué mano no se ve, y nunca da por bueno lo que no vio', () => {
    const s = new Seguidor(hitos)
    const ahora = quieta(s, 1, 1500, 0)
    quieta(s, 5.5, 5000, ahora, (t) => vistas(t).filter((v) => v.lado === 'der'))
    expect(hitos[s.estado.i].id).toBe('l1-entra')
    expect(s.estado.aviso).toMatchObject({ tipo: 'no-se-ve', texto: expect.stringContaining('izquierda') })
  })

  it('no se queda trabada si la cámara se pierde un momento corto', () => {
    const s = new Seguidor(hitos)
    // Un equipo lento: no llega ningún cuadro mientras el corto cruza en la segunda lazada.
    const [x, y] = [paso('lazada-2-asa').fin - 1.5, paso('lazada-2-pasar').inicio + 2]
    let ahora = recorrer(s, 0, x)
    expect(hitos[s.estado.i].id).toBe('l2-cruza')
    ahora = recorrer(s, y, paso('resultado').inicio, { ahora: ahora + 1000 })
    expect(s.estado.terminada).toBe(true)
    const sinVer = hitos.filter((_, k) => s.estado.resultados[k] === 'sin-ver').map((h) => h.id)
    expect(sinVer).toEqual(['l2-cruza', 'l2-abre', 'l2-recibe'])
  })

  it('no confunde las manos cuando el detector dice que las dos son la misma', () => {
    const [izq, der] = vistas(1)
    const antes = { izq: izq.puntos, der: der.puntos }
    expect(asignarLados([{ ...izq, lado: 'der', seguridad: 0.6 }, der], antes)).toEqual(antes)
    expect(asignarLados([{ ...izq, lado: 'der', seguridad: 0.7 }], antes)).toEqual({ izq: izq.puntos })
    // Dos veces la misma mano cuenta como una.
    expect(asignarLados([der, { ...der, lado: 'izq', seguridad: 0.6 }], {})).toEqual({ der: der.puntos })
  })
})
