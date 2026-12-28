import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { instrumentos } from '.'
import { GRUPOS_INSTRUMENTO } from './schema'
import { construirInstrumento, matrizPose } from '../three/instrumentoGeometry'

describe('instrumental', () => {
  it('hay al menos 170 instrumentos con id único y de todos los grupos', () => {
    expect(instrumentos.length).toBeGreaterThanOrEqual(170)
    expect(new Set(instrumentos.map((i) => i.id)).size).toBe(instrumentos.length)
    expect(new Set(instrumentos.map((i) => i.grupo))).toEqual(new Set(GRUPOS_INSTRUMENTO))
  })

  for (const ficha of instrumentos) {
    describe(ficha.nombre, () => {
      const m = construirInstrumento(ficha.modelo)

      it('cada parte y cada dedo señalan un punto que existe en el 3D', () => {
        for (const p of ficha.partes) expect(m.anclas, p.ancla).toHaveProperty(p.ancla)
        for (const t of ficha.tomas) for (const d of t.dedos) expect(m.anclas, `${t.id}: ${d.ancla}`).toHaveProperty(d.ancla)
        expect(new Set(ficha.partes.map((p) => p.ancla)).size).toBe(ficha.partes.length)
      })

      it('la geometría no tiene valores inválidos y cada grupo tiene pose', () => {
        for (const p of m.piezas) {
          const pos = p.geometria.getAttribute('position').array
          expect(pos.length).toBeGreaterThan(0)
          expect(Array.from(pos).every(Number.isFinite)).toBe(true)
          expect(m.grupos).toContain(p.grupo)
        }
        for (const ap of [0, 0.5, 1]) {
          const poses = m.pose(ap)
          for (const g of m.grupos) expect(Array.from(matrizPose(poses[g]).elements).every(Number.isFinite)).toBe(true)
        }
      })

      it('el largo del modelo (sin la hoja del bisturí) se parece al largo de la ficha (±15 %)', () => {
        let min = Infinity
        let max = -Infinity
        for (const p of m.piezas.filter((x) => x.grupo !== 'hoja')) {
          p.geometria.computeBoundingBox()
          min = Math.min(min, p.geometria.boundingBox!.min.x)
          max = Math.max(max, p.geometria.boundingBox!.max.x)
        }
        const largo = max - min
        expect(largo / ficha.modelo.largoMm).toBeGreaterThan(0.85)
        expect(largo / ficha.modelo.largoMm).toBeLessThan(1.15)
      })
    })
  }

  it('al abrir, las puntas de un instrumento con anillas se separan y al cerrar se juntan', () => {
    const ficha = instrumentos.find((i) => i.id === 'pinza-kelly')!
    const m = construirInstrumento(ficha.modelo)
    const punta = new Vector3(...m.anclas.punta.pos)
    const [a0, b0] = ['a', 'b'].map((g) => punta.clone().applyMatrix4(matrizPose(m.pose(0)[g])))
    const [a1, b1] = ['a', 'b'].map((g) => punta.clone().applyMatrix4(matrizPose(m.pose(1)[g])))
    expect(a0.distanceTo(b0)).toBeLessThan(0.01)
    expect(a1.distanceTo(b1)).toBeGreaterThan(10)
  })

  it('las mandíbulas curvas se levantan del plano en que se abren', () => {
    const recta = construirInstrumento(instrumentos.find((i) => i.id === 'portaagujas-mayo-hegar')!.modelo)
    const curva = construirInstrumento(instrumentos.find((i) => i.id === 'pinza-kelly')!.modelo)
    expect(curva.anclas.punta.pos[1]).toBeCloseTo(0)
    expect(curva.anclas.punta.pos[2]).toBeGreaterThan(recta.anclas.punta.pos[2] + 5)
  })

  it('los picos del fórceps se cierran juntos y se abren al separar los mangos', () => {
    for (const f of instrumentos.filter((i) => i.modelo.tipo === 'forceps')) {
      const m = construirInstrumento(f.modelo)
      const y = (ancla: string, ap: number) => new Vector3(...m.anclas[ancla].pos).applyMatrix4(matrizPose(m.pose(ap)[m.anclas[ancla].grupo])).y
      expect(Math.abs(y('punta', 0)), f.id).toBeLessThan(3.5)
      expect(y('punta', 1), f.id).toBeLessThan(y('punta', 0) - 3)
      expect(y('mangos', 1), f.id).toBeGreaterThan(y('mangos', 0) + 3)
    }
  })

  it('los picos del fórceps 150 suben y los del 151 bajan', () => {
    const alto = (id: string) => construirInstrumento(instrumentos.find((i) => i.id === id)!.modelo).anclas.punta.pos[2]
    expect(alto('forceps-150')).toBeGreaterThan(5)
    expect(alto('forceps-151')).toBeLessThan(-5)
  })

  it('ninguna pieza de los instrumentos con mango atraviesa la mesa', () => {
    for (const f of instrumentos.filter((i) => i.modelo.tipo === 'mango' || i.modelo.tipo === 'canula')) {
      const m = construirInstrumento(f.modelo)
      const min = Math.min(...m.piezas.map((p) => { p.geometria.computeBoundingBox(); return p.geometria.boundingBox!.min.y }))
      expect(min + m.elevacion, f.id).toBeCloseTo(0)
    }
  })

  it('un separador autoestático abre las puntas al juntar las anillas', () => {
    const ficha = instrumentos.find((i) => i.id === 'separador-weitlaner')!
    const m = construirInstrumento(ficha.modelo)
    const punta = new Vector3(...m.anclas.punta.pos)
    const anilla = new Vector3(...m.anclas['anilla-a'].pos)
    const pa = (ap: number) => punta.clone().applyMatrix4(matrizPose(m.pose(ap).a))
    const aa = (ap: number) => anilla.clone().applyMatrix4(matrizPose(m.pose(ap).a))
    expect(pa(1).y).toBeGreaterThan(pa(0).y)
    expect(aa(1).y).toBeLessThan(aa(0).y)
  })

  it('los instrumentos que se abren separan sus extremos al abrir', () => {
    // Pieza que se mueve y pieza contra la que cierra, en cada instrumento de forma especial.
    const pares: Record<string, [string, string]> = {
      'especulo-graves': ['valva-anterior', 'valva-posterior'],
      'separador-finochietto': ['brazo-movil', 'brazo-fijo'],
      'separador-balfour': ['brazo-movil', 'valva-central'],
      'clamp-bulldog': ['apoyo-pulgar', 'apoyo-indice'],
      'blefarostato-barraquer': ['asas', 'punta-trabajo'],
      'pinza-kerrison': ['gatillo', 'mango'],
      'pinza-blakesley': ['anilla-pulgar', 'anilla-dedos'],
      'disector-maryland': ['anilla-pulgar', 'anilla-dedos'],
      'portaagujas-laparoscopico': ['palanca', 'mango'],
      'trocar': ['obturador', 'canula'],
      'canula-traqueostomia': ['obturador', 'placa'],
      'anoscopio': ['obturador', 'tubo'],
      'grapadora-piel': ['palanca', 'cuerpo'],
      'clamp-umbilical': ['traba', 'apoyo-indice'],
      'aspirador-ameu': ['embolo', 'cilindro'],
      'perforador-dique': ['punzon', 'rueda'],
      'pinza-cocodrilo': ['anilla-pulgar', 'anilla-dedos'],
      'laringoscopio-miller': ['punta-trabajo', 'mango'],
    }
    for (const [id, [x, y]] of Object.entries(pares)) {
      const m = construirInstrumento(instrumentos.find((i) => i.id === id)!.modelo)
      const distancia = (ap: number) => {
        const punto = (ancla: string) => new Vector3(...m.anclas[ancla].pos).applyMatrix4(matrizPose(m.pose(ap)[m.anclas[ancla].grupo]))
        return punto(x).distanceTo(punto(y))
      }
      // En el bulldog se aprietan las aletas para abrir las mandíbulas.
      if (id === 'clamp-bulldog') expect(distancia(1), id).toBeLessThan(distancia(0))
      else expect(distancia(1), id).toBeGreaterThan(distancia(0) + 0.5)
    }
  })

  it('las mandíbulas que agarran se enfrentan: cada una queda de su lado del plano de cierre', () => {
    for (const id of ['portaagujas-mayo-hegar', 'pinza-kelly', 'pinza-rochester-carmalt', 'clamp-doyen']) {
      const m = construirInstrumento(instrumentos.find((i) => i.id === id)!.modelo)
      for (const [grupo, sg] of [['a', -1], ['b', 1]] as const) {
        const adentro = m.piezas.filter((p) => p.grupo === grupo && p.material === 'acero').flatMap((p) => {
          const pos = p.geometria.getAttribute('position')
          return Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i)]).filter(([x]) => x > 12)
        })
        expect(adentro.length).toBeGreaterThan(100)
        for (const [, y] of adentro) if (y * sg < -0.01) throw new Error(`${id}: la rama ${grupo} cruza al otro lado`)
      }
    }
  })

  it('al apretar el portagrapas los picos se separan, y al inflar un globo este crece', () => {
    const p = construirInstrumento(instrumentos.find((i) => i.id === 'portagrapas')!.modelo)
    const y = (ap: number, ancla: string) => new Vector3(...p.anclas[ancla].pos).applyMatrix4(matrizPose(p.pose(ap).a)).y
    expect((y(1, 'punta-trabajo') - y(0, 'punta-trabajo')) * (y(1, 'mangos') - y(0, 'mangos'))).toBeLessThan(0)
    for (const [id, grupo] of [['tubo-endotraqueal', 'balon'], ['cateter-fogarty', 'globo'], ['sonda-foley', 'globo']]) {
      const m = construirInstrumento(instrumentos.find((i) => i.id === id)!.modelo)
      expect(m.pose(1)[grupo].escala![1]).toBeGreaterThan(m.pose(0)[grupo].escala![1])
    }
  })

  it('el calibre abre las puntas hasta 20 mm, lo que marca su escala', () => {
    const m = construirInstrumento(instrumentos.find((i) => i.id === 'calibre-castroviejo')!.modelo)
    const punta = new Vector3(...m.anclas['punta-trabajo'].pos)
    const en = (ap: number) => punta.clone().applyMatrix4(matrizPose(m.pose(ap).movil))
    expect(en(1).y - en(0).y).toBeCloseTo(20, 0)
  })

  it('las anillas de un separador autoestático no se enciman al abrirlo del todo', () => {
    for (const id of ['separador-weitlaner', 'separador-gelpi', 'abrebocas-molt']) {
      const m = construirInstrumento(instrumentos.find((i) => i.id === id)!.modelo)
      const y = (g: 'a' | 'b') => new Vector3(...m.anclas[`anilla-${g}`].pos).applyMatrix4(matrizPose(m.pose(1)[g])).y
      // Las anclas van en el borde de afuera: dos anillas de 11 mm de radio necesitan esa distancia.
      expect(y('a') - y('b'), id).toBeGreaterThan(30)
    }
  })

  it('el estilete de la aguja de Veress asoma en reposo y se esconde al empujarlo', () => {
    const m = construirInstrumento(instrumentos.find((i) => i.id === 'aguja-veress')!.modelo)
    const x = (ap: number) => new Vector3(...m.anclas.estilete.pos).applyMatrix4(matrizPose(m.pose(ap).estilete)).x
    expect(x(0)).toBeGreaterThan(m.anclas['punta-trabajo'].pos[0])
    expect(x(1)).toBeLessThan(m.anclas['punta-trabajo'].pos[0])
  })

  it('cada ficha tiene una especialidad y no repite ninguna', () => {
    for (const f of instrumentos) expect(new Set(f.especialidades).size).toBe(f.especialidades.length)
  })

  it('el bisturí arma todas las hojas compatibles', () => {
    for (const f of instrumentos.filter((i) => i.modelo.tipo === 'bisturi')) {
      if (f.modelo.tipo !== 'bisturi') continue
      for (const h of f.modelo.hojasCompatibles) {
        const m = construirInstrumento(f.modelo, h)
        expect(m.anclas.punta).toBeDefined()
      }
    }
  })
})
