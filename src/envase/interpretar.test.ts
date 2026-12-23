import { describe, expect, it } from 'vitest'
import { envases, hilos, lexicoEnvases } from '../content'
import { interpretar, metricoDe, vencido, type Campo, type Linea } from './interpretar'

/** Una línea en (x, y); el ancho sale del número de letras. */
const l = (texto: string, x: number, y: number, alto = 2): Linea => ({ texto, confianza: 0.95, caja: { x, y, ancho: texto.length * alto * 0.5, alto } })
const valores = (lineas: Linea[]) => {
  const { datos } = interpretar(lineas)
  return Object.fromEntries(Object.entries(datos).map(([c, d]) => [c, d.valor])) as Partial<Record<Campo, string>>
}

describe('leer el texto de un envase', () => {
  it('reconoce los datos de un envase completo', () => {
    const v = valores([
      l('3-0', 10, 10, 5), l('2 Ph.Eur.', 10, 17), l('MH-1', 10, 22), l('31 mm 1/2c', 10, 25), l('Taperpoint', 10, 28), l('70 cm', 10, 33),
      l('COATED VICRYL Plus', 40, 10, 4), l('Polyglactin 910', 40, 17),
      l('REF', 40, 25), l('VCP319', 45, 25), l('LOT', 40, 30), l('AG8HLQP0', 45, 30), l('2028-06', 45, 34), l('STERILE', 40, 38), l('EO', 50, 38),
    ])
    expect(v).toEqual({
      marca: 'Vicryl Plus', hilo: 'poliglactina-910', usp: '3-0', metrico: '2', largoHilo: '70',
      codigoAguja: 'MH-1', largoAguja: '31', curvatura: '1/2', punta: 'conica',
      referencia: 'VCP319', lote: 'AG8HLQP0', caducidad: '2028-06', esterilizacion: 'EO',
    })
  })

  it('con etiquetas en inglés y todo en la misma línea', () => {
    const v = valores([
      l('SILK BRAIDED Non Absorbable Suture', 10, 5), l('USP: 2/0  METRIC: 3', 10, 10), l('Length: 75cm', 10, 14),
      l('30mm 3/8 reverse cutting', 10, 18), l('LOT: 230726', 10, 22), l('Mfg: 07 2023 Exp: 07 2028', 10, 26),
    ])
    expect(v).toMatchObject({
      hilo: 'seda', usp: '2-0', metrico: '3', largoHilo: '75', largoAguja: '30', curvatura: '3/8', punta: 'cortante_reversa',
      lote: '230726', fabricacion: '2023-07', caducidad: '2028-07',
    })
  })

  it('la curvatura y las fechas no se confunden con el calibre', () => {
    const v = valores([l('25 mm 3/8', 10, 10), l('2027-08-01', 10, 20), l('10/2026', 10, 24)])
    expect(v.usp).toBeUndefined()
    expect(v.caducidad).toBe('2027-08-01')
  })

  it('tolera una letra mal leída en la marca, pero no inventa marcas en palabras cortas', () => {
    expect(valores([l('PROLEME', 10, 10)]).marca).toBe('Prolene')
    expect(valores([l('SIDE', 10, 10), l('POST', 10, 14), l('PGS', 10, 18)])).toEqual({})
  })

  it('marca lo que deduce', () => {
    const { datos } = interpretar([l('ETHILON', 10, 10), l('5-0', 10, 20)])
    expect(datos.hilo).toMatchObject({ valor: 'nylon', origen: 'deducido' })
    expect(datos.metrico).toMatchObject({ valor: '1', origen: 'deducido' })
  })

  it('el catgut usa su propia equivalencia métrica', () => {
    expect(metricoDe('3-0', 'catgut-cromico')).toBe(3)
    expect(metricoDe('3-0', 'seda')).toBe(2)
    expect(interpretar([l('CATGUT CHROMIC', 10, 5), l('3-0', 10, 10), l('3 Ph. Eur.', 10, 14)]).avisos).toEqual([])
  })

  it('recupera el punto decimal perdido del calibre métrico', () => {
    expect(valores([l('4-0', 10, 10), l('15 Ph. Eur.', 10, 14)]).metrico).toBe('1.5')
    expect(valores([l('07 Ph. Eur.', 10, 14)])).toMatchObject({ metrico: '0.7', usp: '6-0' })
  })

  it('avisa cuando algo no concuerda', () => {
    expect(interpretar([l('3-0', 10, 10), l('4 Ph. Eur.', 10, 14)]).avisos).toHaveLength(1)
    expect(interpretar([l('PROLENE', 10, 10), l('Silk', 10, 14)]).avisos[0]).toMatch(/no coinciden/)
    expect(interpretar([l('Nylon', 10, 10), l('Absorbable', 10, 14)]).avisos[0]).toMatch(/absorbible/)
    expect(interpretar([l('Nylon', 10, 10), l('Non-absorbable', 10, 14)]).avisos).toEqual([])
    expect(interpretar([l('25 mm 3/8 cutting', 10, 10)])).toMatchObject({ avisos: [expect.stringMatching(/cortante/)] })
    expect(interpretar([l('FOR TRAINING ONLY', 10, 10)]).avisos[0]).toMatch(/entrenamiento/)
  })

  // Texto tal como salió de fotos reales de 800 px (las de /agujas/envases).
  it('entiende etiquetas pegadas, letras perdidas y puntos decimales que faltan', () => {
    const prolene = valores([l('PROLENE*', 40, 20, 4), l('8750', 70, 15, 3), l('[OTTL8CDBMO', 10, 20), l('2009-12', 10, 24), l('M-3', 25, 18, 3), l('155mm3/8c', 25, 22), l('(0.7Pn Eur.)', 25, 14), l('6-0', 25, 9, 4)])
    expect(prolene).toMatchObject({ usp: '6-0', metrico: '0.7', largoAguja: '15.5', curvatura: '3/8', codigoAguja: 'M-3', lote: 'TL8CDBMO', referencia: '8750', caducidad: '2009-12' })
    const silk = valores([l('SILK BRAIDED', 10, 5), l('OT230726', 10, 20), l('M072023', 10, 26), l('Exp:072028', 10, 32)])
    expect(silk).toEqual({ hilo: 'seda', lote: '230726', fabricacion: '2023-07', caducidad: '2028-07' })
    expect(valores([l('MDREF87305B', 10, 5), l('2020012027-0801', 10, 20)])).toEqual({ referencia: '87305B', caducidad: '2027-08-01' })
    expect(valores([l('LOT906442022-09-01', 10, 20)]).lote).toBe('90644')
    expect(valores([l('LOTTGBHML', 10, 5), l('82013-12', 10, 20), l('CE0086', 40, 5), l('E2797', 40, 10)])).toEqual({ lote: 'TGBHML', caducidad: '2013-12' })
  })

  // Envases que mandó Itati; el texto es el que leyó la web en sus fotos.
  it('no confunde al fabricante Ethicon con la marca Ethilon', () => {
    const { datos, avisos } = interpretar([l('SEDA/', 30, 10), l('SILK', 30, 14), l("ETHICON'", 30, 30), l('X-20', 10, 20), l('D 2763', 45, 10)])
    expect(datos.marca).toBeUndefined()
    expect(datos).toMatchObject({ hilo: { valor: 'seda', origen: 'leido' }, codigoAguja: { valor: 'X-20' }, referencia: { valor: 'D 2763' } })
    expect(avisos).toEqual([])
  })

  it('lee el calibre 0, el símbolo de punta pegado a los números y el lote sin su etiqueta', () => {
    const v = valores([
      l('0', 10, 8, 5), l('(3.5Metric)', 10, 14), l('70cm', 10, 18), l('SH', 12, 23), l('1/2026mm', 10, 28), l('VICRYLM', 30, 10, 4), l('J318', 60, 10, 3),
      { ...l('AJ4183', 90, 15), caja: { x: 90, y: 12, ancho: 2, alto: 9 } }, { ...l('2022-07', 93, 15), caja: { x: 93, y: 12, ancho: 2, alto: 9 } },
    ])
    expect(v).toMatchObject({ marca: 'Vicryl', usp: '0', metrico: '3.5', largoHilo: '70', codigoAguja: 'SH', largoAguja: '26', curvatura: '1/2', referencia: 'J318', lote: 'AJ4183', caducidad: '2022-07' })
  })

  it('un envase de hebras sin aguja', () => {
    const { datos } = interpretar([l('1', 20, 10, 6), l('(4 Metric)', 18, 20), l('10x75cm', 16, 24), l('SEDA-SILK', 45, 20), l('SA87T', 70, 10, 3), l('LLOTE', 10, 45), l('AJ3229', 16, 45)])
    expect(datos).toMatchObject({ usp: { valor: '1', origen: 'leido' }, hilo: { valor: 'seda' }, lote: { valor: 'AJ3229' }, referencia: { valor: 'SA87T' }, largoHilo: { valor: '75', nota: 'Trae 10 hebras de este largo.' } })
    expect(datos.largoAguja).toBeUndefined()
  })

  it('un envase sin texto útil no da datos', () => {
    expect(interpretar([])).toEqual({ datos: {}, avisos: [] })
  })

  it('el hilo escrito en las fotos de la web se reconoce', () => {
    const conHilo = envases.flatMap((e) => {
      const m = e.marcas.find((x) => x.campo.startsWith('Hilo') && /[A-Z]{4}/.test(x.texto))
      return m ? [[e.id, m.texto] as const] : []
    })
    expect(conHilo.length).toBeGreaterThan(4)
    for (const [id, texto] of conHilo) expect(valores([l(texto, 10, 10)]).hilo, id).toBeDefined()
  })
})

describe('vencimiento', () => {
  it('si solo dice el mes, vale hasta su último día', () => {
    expect(vencido('2026-12', new Date(2026, 11, 31, 23))).toBe(false)
    expect(vencido('2026-12', new Date(2027, 0, 1))).toBe(true)
    expect(vencido('2026-12-10', new Date(2026, 11, 10, 12))).toBe(false)
    expect(vencido('2026-12-10', new Date(2026, 11, 11))).toBe(true)
    expect(vencido('pronto', new Date())).toBeNull()
  })
})

describe('léxico', () => {
  it('cada hilo del léxico tiene ficha, y cada ficha se puede reconocer', () => {
    const ids = new Set(hilos.map((h) => h.id))
    const usados = new Set([...lexicoEnvases.marcas, ...lexicoEnvases.materiales].flatMap((m) => (m.hilo ? [m.hilo] : [])))
    for (const id of usados) expect(ids, id).toContain(id)
    for (const id of ids) expect(usados, id).toContain(id)
  })

  it('las marcas de cada ficha de hilo llevan a esa ficha', () => {
    for (const h of hilos) for (const m of h.marcas) expect(valores([l(m, 10, 10)]).hilo, m).toBe(h.id)
  })
})
