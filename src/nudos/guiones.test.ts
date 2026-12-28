import { describe, expect, it } from 'vitest'
import { anguloEntrada, modeloAguja, pasada, V, vueltasEntre } from './geometria'
import { animacion, AGUJA_PIEL, GUIONES } from './guiones'
import type { Vector3 } from 'three'
import { capsulas } from './contacto'
import { manoEn, puntoMano } from './mano'
import { RADIO_CORDON } from './manual'
import { evaluar, pasoEn } from './motor'
import { CAPAS } from './tejido'

const ids = Object.keys(GUIONES)

describe('geometría', () => {
  it('una pasada con profundidad igual a la mitad de la mordida entra a 90°', () => {
    const P = pasada(V(0, 0, 5), V(0, 0, -5), V(0, -1, 0), 5)
    expect(anguloEntrada(P)).toBeCloseTo(90, 3)
    expect(P.barrido).toBeCloseTo(Math.PI, 3)
  })

  it('la aguja 3/8 de 13 mm tiene el radio esperado', () => {
    const m = modeloAguja(AGUJA_PIEL)
    expect(m.radio).toBeCloseTo(13 / ((3 / 8) * 2 * Math.PI), 1)
    expect((m.abarca * 180) / Math.PI).toBeCloseTo(135, 0)
  })
})

describe.each(ids)('animación %s', (id) => {
  const a = animacion(id)

  it('dura entre 20 s y 3 min y tiene pasos', () => {
    expect(a.duracion).toBeGreaterThan(20)
    expect(a.duracion).toBeLessThan(180)
    expect(a.pasos.length).toBeGreaterThan(3)
  })

  it('cada cuadro (a 10 por segundo) tiene un hilo válido', () => {
    for (let t = 0; t <= a.duracion; t += 0.1) {
      const e = evaluar(a, t)
      expect(e.hilo.length).toBeGreaterThan(0)
      for (const trozo of e.hilo) {
        expect(trozo.p.length).toBeGreaterThan(1)
        expect(trozo.r.length).toBe(trozo.p.length)
        for (const q of trozo.p) expect(Number.isFinite(q.x + q.y + q.z)).toBe(true)
      }
      if (e.aguja) expect(Number.isFinite(e.aguja.p.x + e.aguja.q.w)).toBe(true)
    }
  })

  it('el extremo del hilo no da saltos entre cuadros seguidos (salvo al cortar)', () => {
    let previo = evaluar(a, 0)
    for (let t = 1 / 30; t <= a.duracion; t += 1 / 30) {
      const e = evaluar(a, t)
      const paso = a.pasos[pasoEn(a, t)].id
      if (e.hilo.length === previo.hilo.length && !paso.startsWith('cortar') && paso !== 'siguientes' && !(id === 'intradermica' && paso === 'resultado') && !paso.endsWith('nudo-inicial-3')) {
        const fin = e.hilo[e.hilo.length - 1].p
        const finPrevio = previo.hilo[previo.hilo.length - 1].p
        expect(fin[fin.length - 1].distanceTo(finPrevio[finPrevio.length - 1]), `t = ${t.toFixed(2)} (${paso})`).toBeLessThan(6)
      }
      previo = e
    }
  })

  it('tiene puntos críticos y todos cumplen lo esperado', () => {
    expect(a.criticos.length).toBeGreaterThan(0)
    for (const c of a.criticos) {
      expect(Math.abs(c.medido - c.objetivo), `${c.tipo} en ${c.paso}: ${c.medido}`).toBeLessThanOrEqual(c.tolerancia)
      expect(c.t).toBeGreaterThanOrEqual(0)
      expect(c.t).toBeLessThanOrEqual(a.duracion)
    }
  })
})

it('los nudos alternan el sentido de las lazadas', () => {
  for (const id of ['nudo-instrumental', 'nudo-cirujano', 'punto-simple']) {
    const alt = animacion(id).criticos.filter((c) => c.tipo === 'alternancia')
    expect(alt.length).toBe(2)
    expect(alt.every((c) => c.medido === 1)).toBe(true)
  }
})

it('el nudo de abuela no alterna, y el corredizo se bloquea con lazadas alternadas', () => {
  const alternancias = (id: string) => animacion(id).criticos.filter((c) => c.tipo === 'alternancia').map((c) => c.medido)
  expect(alternancias('nudo-abuela')).toEqual([0])
  expect(alternancias('nudo-corredizo')).toEqual([0, 1, 1])
})

it('el punto dérmico invertido no sale a la piel y el de Lembert no llega a la luz', () => {
  const alturas = (id: string, t: number) => evaluar(animacion(id), t).hilo.flatMap((h) => h.p.map((q) => q.y))
  const dermico = animacion('dermico-invertido')
  expect(Math.max(...alturas('dermico-invertido', dermico.duracion))).toBeLessThan(0)
  const lembert = animacion('lembert')
  const grosor = CAPAS.intestino[CAPAS.intestino.length - 1].hasta
  expect(Math.min(...alturas('lembert', lembert.duracion))).toBeGreaterThan(-Math.abs(grosor))
})

it('las suturas de piel entran perpendiculares', () => {
  for (const id of ['punto-simple', 'continua-simple', 'colchonero-vertical', 'colchonero-horizontal', 'continua-bloqueada']) {
    const ang = animacion(id).criticos.filter((c) => c.tipo === 'angulo')
    expect(ang.length).toBeGreaterThan(0)
    for (const c of ang) expect(c.medido).toBeGreaterThan(85)
  }
})

it('cada técnica tiene ficha y los pasos de la ficha coinciden con los de la animación', async () => {
  const { tecnicas } = await import('../content')
  expect(tecnicas.map((t) => t.id).sort()).toEqual(ids.slice().sort())
  for (const t of tecnicas) {
    const a = animacion(t.id)
    expect(t.pasos.map((p) => p.id), t.id).toEqual(a.pasos.map((p) => p.id))
  }
})

describe('la aguja sigue su propia curva', () => {
  for (const id of Object.keys(GUIONES)) {
    it(`${id}: ninguna pasada es mucho más cerrada que la aguja`, () => {
      // Si el círculo de la pasada es más chico que el de la aguja, la aguja tiene que dar
      // vueltas de más para entrar y salir (lo que Itati vio en la intradérmica).
      for (const p of animacion(id).pasadas) expect(p.radioPasada, p.paso).toBeGreaterThanOrEqual(p.radioAguja * 0.8)
    })
  }
})


describe('nudos a mano', () => {
  const manuales = ids.filter((id) => animacion(id).aMano)

  it.each(manuales)('%s: las lazadas se alternan y las manos no dejan de sostener el hilo', (id) => {
    const a = animacion(id)
    expect(a.criticos.filter((c) => c.tipo === 'alternancia').map((c) => c.medido)).toEqual([1, 1])
    for (let t = 0; t <= a.duracion; t += 0.25) {
      const e = evaluar(a, t)
      expect(e.manos).toBeDefined()
      expect(e.hilo.length).toBe(2)
      for (const h of e.hilo) for (const q of h.p) expect(Number.isFinite(q.x + q.y + q.z)).toBe(true)
    }
  })

  it.each(manuales)('%s: el cabo pasa por el asa hacia el mismo lado con que después se aprieta la lazada', (id) => {
    const a = animacion(id)
    const vueltas = (paso: string) => {
      const p = a.pasos.find((x) => x.id === paso)!
      const [corto, largo] = evaluar(a, p.fin - 0.01).hilo
      return vueltasEntre(corto.p, largo.p)
    }
    // Con la mano izquierda todo se ve en un espejo, y el sentido de giro también.
    const s = id === 'mano-una-izquierda' ? -1 : 1
    const antes = vueltas('posicion')
    expect(s * (vueltas('lazada-1-pasar') - antes)).toBeLessThan(-0.6)
    expect(s * (vueltas('lazada-1-ajustar') - antes)).toBeLessThan(-0.6)
    const primera = vueltas('lazada-2-asa')
    expect(s * (vueltas('lazada-2-pasar') - primera)).toBeGreaterThan(0.6)
    expect(s * (vueltas('lazada-2-ajustar') - primera)).toBeGreaterThan(0.6)
  })

  // Itati (2026-12-23): «debes mejorar el movimiento de los dedos que no atraviesen el hilo».
  describe.each(manuales)('%s: los dedos no atraviesan el hilo', (id) => {
    const a = animacion(id)
    const aTramo = (q: Vector3, p: Vector3, r: Vector3): [distancia: number, f: number] => {
      const [x, y, z] = [r.x - p.x, r.y - p.y, r.z - p.z]
      const f = Math.min(1, Math.max(0, ((q.x - p.x) * x + (q.y - p.y) * y + (q.z - p.z) * z) / (x * x + y * y + z * z || 1)))
      return [Math.hypot(q.x - p.x - f * x, q.y - p.y - f * y, q.z - p.z - f * z), f]
    }

    it('el hilo se apoya sobre la piel y nunca se hunde en un dedo ni en la palma', { timeout: 60_000 }, () => {
      for (let t = 0; t <= a.duracion; t += 1 / 12) {
        const e = evaluar(a, t)
        const huesos = (['izq', 'der'] as const).flatMap((l) => capsulas(e.manos![l], l).map((c) => {
          const centro = c.a.clone().add(c.b).multiplyScalar(0.5)
          return { ...c, l, centro, cerca: (centro.distanceTo(c.a) + Math.max(c.ra, c.rb)) ** 2 }
        }))
        // Entre las yemas que lo pinzan y dentro del puño va apretado: ahí no se mide.
        const yemas = (['izq', 'der'] as const).flatMap((l) => (['pinza', 'pinzaMedio'] as const).map((p) => puntoMano(e.manos![l], l, p)))
        const puno = (['punoBoca', 'punoMedio', 'punoMenique', 'punoSale'] as const).map((p) => puntoMano(e.manos!.izq, 'izq', p))
        for (const h of e.hilo) for (const q of h.p) {
          for (const c of huesos) {
            if (q.distanceToSquared(c.centro) > c.cerca) continue
            const [d, f] = aTramo(q, c.a, c.b)
            if (c.ra + (c.rb - c.ra) * f + RADIO_CORDON - d < 0.35) continue
            const apretado = yemas.some((y) => y.distanceTo(q) < 1.15) || puno.some((p, i) => i > 0 && aTramo(q, puno[i - 1], p)[0] < 1.1)
            expect(apretado, `t = ${t.toFixed(2)}: el hilo entra en ${c.l} ${c.hueso}`).toBe(true)
          }
        }
      }
    })

    it('entre un cuadro y el siguiente el hilo no salta al otro lado de un dedo', { timeout: 60_000 }, () => {
      // El dedo más fino, con el hilo a cada lado, mide unas 2,3 unidades.
      let antes: Vector3[][] | undefined
      for (let t = 0; t <= a.duracion; t += 1 / 30) {
        const ahora = evaluar(a, t).hilo.map((h) => h.p)
        antes?.forEach((viejo, k) => {
          let j = 1
          for (const q of ahora[k]) {
            // El más cercano suele estar al lado del anterior; si no, se busca en todo el hilo.
            let d = Infinity
            for (let i = Math.max(1, j - 4); i < Math.min(viejo.length, j + 8); i++) {
              const x = aTramo(q, viejo[i - 1], viejo[i])[0]
              if (x < d) [d, j] = [x, i]
            }
            if (d > 0.5) for (let i = 1; i < viejo.length; i++) d = Math.min(d, aTramo(q, viejo[i - 1], viejo[i])[0])
            if (d > 1.6) expect(d, `t = ${t.toFixed(2)}, cabo ${k}`).toBeLessThan(1.6)
          }
        })
        antes = ahora
      }
      expect(antes).toBeDefined()
    })
  })

  it('cada mano se coloca con el punto pedido exactamente en su lugar', () => {
    const e = evaluar(animacion('mano-dos-manos'), 0)
    for (const lado of ['izq', 'der'] as const) {
      const m = e.manos![lado]
      const donde = V(1, 2, 3)
      const movida = manoEn(lado, m.gesto, 'pinza', donde, V(1, 0, 0), V(0, -1, 0))
      expect(puntoMano(movida, lado, 'pinza').distanceTo(donde)).toBeLessThan(1e-6)
    }
  })
})
