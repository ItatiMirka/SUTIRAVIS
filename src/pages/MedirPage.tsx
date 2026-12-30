import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatoMm } from '../content/formato'
import { tecnicas } from '../content'
import { detectarTarjeta, PPM, rectificarVentana, TEXTO_FALLO, type Imagen } from '../medicion/detectar'
import { ErrorFoto } from '../medicion/archivo'
import EditorPuntadas from '../medicion/EditorPuntadas'
import { abrirFoto, esLineaPosible, guardarLineaControl, leerLineaControl } from '../medicion/foto'
import type { Punto } from '../medicion/geometria'
import { LINEA_CONTROL_MM, TARJETA } from '../medicion/marcador'
import { cruzaHerida, medir, orientar, respectoHerida, type Medidas, type Puntada } from '../medicion/medidas'
import { proponerPuntadas } from '../medicion/proponer'
import { guardarPruebas, leerMm, leerPruebas, medidasPorComparar } from '../medicion/validacion'
import { practicaDeFoto } from '../practica/datos'
import { nuevoId, registrarPractica } from '../progreso/almacen'
import { CabeceraNudos } from './NudosPage'

/** Técnicas cuyo hilo cruza la herida a la vista, de una entrada a una salida. */
const MEDIBLES = ['punto-simple', 'continua-simple']
const { ancho: W, alto: H } = TARJETA.ventana
const HERIDA_INICIAL: Punto[] = [{ x: 12, y: H / 2 }, { x: W - 12, y: H / 2 }]

type Etapa = 'foto' | 'herida' | 'puntadas' | 'regla' | 'resultado'
const principal = 'rounded-full bg-quirofano-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800 disabled:opacity-50'
const secundario = 'rounded-full px-4 py-2.5 text-sm text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50'

function LineaControl({ valor, onCambio }: { valor: number | null; onCambio: (v: number | null) => void }) {
  const [texto, setTexto] = useState(valor === null ? '' : String(valor).replace('.', ','))
  const leido = leerMm(texto)
  const mal = texto.trim() !== '' && (leido === null || !esLineaPosible(leido))
  return (
    <div className="space-y-1 text-sm">
      <label className="flex flex-wrap items-center gap-2">
        <span>La línea de 100 mm de tu hoja impresa mide</span>
        <input
          inputMode="decimal"
          value={texto}
          placeholder="100"
          aria-invalid={mal}
          onChange={(e) => {
            setTexto(e.target.value)
            const v = leerMm(e.target.value)
            if (v !== null && esLineaPosible(v)) {
              guardarLineaControl(v)
              onCambio(v)
            } else onCambio(null)
          }}
          className="w-20 rounded-lg border border-quirofano-200 bg-white px-2 py-1.5"
        />
        <span>mm con tu regla</span>
      </label>
      {mal && <p className="text-rose-700">Tiene que ser un número entre 85 y 110. Si da otra cosa, vuelve a imprimir al 100 %.</p>}
    </div>
  )
}

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string | null; detalle?: string }) {
  return (
    <div className="rounded-xl border border-quirofano-100 bg-white p-4">
      <dt className="text-sm text-slate-600">{titulo}</dt>
      <dd className="mt-1 text-xl font-semibold text-quirofano-900 tabular-nums">{valor ?? <span className="text-base font-medium text-amber-800">No se pudo medir</span>}</dd>
      {detalle && valor && <dd className="mt-0.5 text-xs text-slate-600">{detalle}</dd>}
    </div>
  )
}

function Resultado({ m }: { m: Medidas }) {
  return (
    <div className="space-y-4">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Dato titulo="Separación entre puntos" valor={m.separacion && formatoMm(m.separacion.media)} detalle={m.separacion ? `de ${formatoMm(m.separacion.min)} a ${formatoMm(m.separacion.max)}` : undefined} />
        <Dato titulo="Distancia al borde" valor={m.borde && formatoMm(m.borde.media)} detalle={m.borde ? `de ${formatoMm(m.borde.min)} a ${formatoMm(m.borde.max)}` : undefined} />
        <Dato titulo="Diferencia entre los dos bordes" valor={m.asimetriaMedia === null ? null : formatoMm(m.asimetriaMedia)} detalle="promedio; 0 es simétrico" />
        <Dato titulo="Alineación" valor={m.inclinacionMedia === null ? null : `${Math.round(m.inclinacionMedia)}°`} detalle="inclinación promedio; 0° es perpendicular a la herida" />
      </dl>
      <div className="overflow-x-auto rounded-xl border border-quirofano-100 bg-white">
        <table className="w-full min-w-[440px] text-left text-sm tabular-nums">
          <thead className="bg-quirofano-50 text-quirofano-800">
            <tr>
              <th className="px-3 py-2 font-medium">Puntada</th>
              <th className="px-3 py-2 font-medium">Borde de arriba</th>
              <th className="px-3 py-2 font-medium">Borde de abajo</th>
              <th className="px-3 py-2 font-medium">Inclinación</th>
              <th className="px-3 py-2 font-medium">Hasta la siguiente</th>
            </tr>
          </thead>
          <tbody>
            {m.puntadas.map((p, i) => (
              <tr key={i} className="border-t border-quirofano-50">
                <td className="px-3 py-2 font-medium">{i + 1}</td>
                <td className="px-3 py-2">{formatoMm(p.bordeA)}</td>
                <td className="px-3 py-2">{formatoMm(p.bordeB)}</td>
                <td className="px-3 py-2">{Math.round(p.inclinacion)}°</td>
                <td className="px-3 py-2">{i < m.separaciones.length ? formatoMm(m.separaciones[i]) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-700">
        Como referencia, en puntos simples la separación suele ser parecida a la distancia al borde, y las dos distancias al borde, iguales
        entre sí. La medida exacta depende de la zona y del grosor de la piel.
      </p>
    </div>
  )
}

/** Pide las medidas con regla antes de mostrar las de la foto, para que una no influya en la otra. */
function FormularioRegla({ m, tecnica, onListo }: { m: Medidas; tecnica: string; onListo: (guardado: boolean) => void }) {
  const pedidas = medidasPorComparar(m)
  const [valores, setValores] = useState<Record<string, string>>({})
  const clave = (c: { tipo: string; donde: string }) => `${c.tipo}:${c.donde}`
  const leidas = pedidas.flatMap((c) => {
    const regla = leerMm(valores[clave(c)] ?? '')
    return regla === null ? [] : [{ ...c, regla }]
  })
  const invalidas = pedidas.some((c) => (valores[clave(c)] ?? '').trim() !== '' && leerMm(valores[clave(c)]) === null)
  const completa = leidas.some((c) => c.tipo === 'borde') && (m.separaciones.length === 0 || leidas.some((c) => c.tipo === 'separacion'))
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const prueba = { id: nuevoId(), fecha: new Date().toISOString().slice(0, 10), tecnica, comparaciones: leidas }
        onListo(guardarPruebas([...leerPruebas(), prueba]))
      }}
    >
      <h2 className="text-lg font-semibold text-quirofano-900">Ahora mide la sutura con tu regla</h2>
      <p className="max-w-2xl text-sm text-slate-700">
        Los números corresponden a los de la foto. Mide sobre la sutura real, no sobre la pantalla. Puedes dejar vacías las que no
        puedas medir. Las medidas de la foto aparecen después de guardar.
      </p>
      {(['separacion', 'borde'] as const).map((tipo) => {
        const grupo = pedidas.filter((c) => c.tipo === tipo)
        if (grupo.length === 0) return null
        return (
          <fieldset key={tipo} className="space-y-2">
            <legend className="text-sm font-medium text-quirofano-800">{tipo === 'separacion' ? 'Separación entre puntadas (mm)' : 'Distancia de cada punto al borde de la herida (mm)'}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {grupo.map((c) => (
                <label key={clave(c)} className="flex items-center justify-between gap-2 rounded-lg border border-quirofano-100 bg-white px-3 py-2 text-sm">
                  <span>{tipo === 'separacion' ? `De ${c.donde.replace('-', ' a ')}` : c.donde}</span>
                  <input inputMode="decimal" value={valores[clave(c)] ?? ''} onChange={(e) => setValores((v) => ({ ...v, [clave(c)]: e.target.value }))} className="w-14 rounded-md border border-quirofano-200 px-1.5 py-1 text-right" />
                </label>
              ))}
            </div>
          </fieldset>
        )
      })}
      {invalidas && <p role="alert" className="text-sm text-rose-700">Hay un valor que no es un número en milímetros.</p>}
      <button type="submit" disabled={!completa || invalidas} className={principal}>Guardar y comparar con la foto</button>
    </form>
  )
}

export default function MedirPage() {
  const [q, setQ] = useSearchParams()
  const tecnica = MEDIBLES.includes(q.get('tecnica') ?? '') ? q.get('tecnica')! : MEDIBLES[0]
  const esPrueba = q.get('prueba') === '1'
  const [linea, setLinea] = useState(leerLineaControl)
  const [etapa, setEtapa] = useState<Etapa>('foto')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [vista, setVista] = useState<Imagen | null>(null)
  const [herida, setHerida] = useState(HERIDA_INICIAL)
  const [puntadas, setPuntadas] = useState<Puntada[]>([])
  const [ejemplo, setEjemplo] = useState(false)
  const [guardado, setGuardado] = useState(true)
  /** Fecha e id de esta medición: si se corrigen los puntos, el historial se actualiza en vez de repetirse. */
  const medicion = useRef<{ id: string; inicio: Date } | null>(null)
  const cima = useRef<HTMLDivElement>(null)
  // Si se elige otra foto mientras se abre la anterior, gana la última.
  const pedido = useRef(0)

  useEffect(() => {
    if (etapa !== 'foto') cima.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [etapa])

  const abrir = async (archivo: Blob, deEjemplo: boolean) => {
    const n = ++pedido.current
    setOcupado(true)
    setAviso(null)
    try {
      const foto = await abrirFoto(archivo)
      // Deja que se pinte «Buscando la tarjeta» antes del cálculo.
      await new Promise((r) => setTimeout(r, 30))
      if (n !== pedido.current) return
      const d = detectarTarjeta(foto)
      if (!d.ok) {
        setAviso(TEXTO_FALLO[d.motivo])
        return
      }
      medicion.current = { id: nuevoId(), inicio: new Date() }
      setVista(rectificarVentana(foto, d.aFoto))
      setHerida(HERIDA_INICIAL)
      setPuntadas([])
      setEjemplo(deEjemplo)
      setEtapa('herida')
    } catch (e) {
      if (n === pedido.current) setAviso(e instanceof ErrorFoto ? e.message : 'No pudimos abrir esta foto. Prueba con otra.')
    } finally {
      if (n === pedido.current) setOcupado(false)
    }
  }

  const abrirEjemplo = async () => {
    setOcupado(true)
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}ejemplo-medicion.jpg`)
      if (!r.ok) throw new Error(String(r.status))
      await abrir(await r.blob(), true)
    } catch {
      setOcupado(false)
      setAviso('No se pudo cargar la foto de ejemplo.')
    }
  }

  const buscar = () => {
    if (!vista) return
    const h = orientar(herida)
    setHerida(h)
    const p = proponerPuntadas(vista, PPM, h)
    setPuntadas(p)
    setAviso(p.length === 0 ? 'No se encontraron puntadas solas en la foto. Agrégalas a mano.' : null)
    setEtapa('puntadas')
  }

  const agregarPuntada = () => {
    // Va en el hueco más grande, perpendicular a la herida.
    const a = herida[0]
    const b = herida[herida.length - 1]
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }
    const ss = [0, ...puntadas.map((p) => (respectoHerida(herida, p.a).s + respectoHerida(herida, p.b).s) / 2).sort((x, y) => x - y), L]
    const hueco = ss.slice(1).map((s, i) => ({ s: (s + ss[i]) / 2, g: s - ss[i] })).sort((x, y) => y.g - x.g)[0]
    const c = { x: a.x + u.x * hueco.s, y: a.y + u.y * hueco.s }
    const n = { x: u.y * 5, y: -u.x * 5 }
    setPuntadas([...puntadas, { a: { x: c.x + n.x, y: c.y + n.y }, b: { x: c.x - n.x, y: c.y - n.y } }])
    setAviso(null)
  }

  const agregarQuiebre = () => {
    const largos = herida.slice(1).map((p, i) => Math.hypot(p.x - herida[i].x, p.y - herida[i].y))
    const i = largos.indexOf(Math.max(...largos))
    const m = { x: (herida[i].x + herida[i + 1].x) / 2, y: (herida[i].y + herida[i + 1].y) / 2 }
    setHerida([...herida.slice(0, i + 1), m, ...herida.slice(i + 1)])
  }

  const m = medir(herida, puntadas, (linea ?? LINEA_CONTROL_MM) / LINEA_CONTROL_MM)
  const malas = puntadas.filter((p) => !cruzaHerida(herida, p)).length

  const confirmar = () => {
    setAviso(null)
    if (esPrueba && !ejemplo) {
      setEtapa('regla')
      return
    }
    setEtapa('resultado')
    if (!ejemplo && medicion.current) registrarPractica(practicaDeFoto(tecnica, medicion.current.inicio, m), medicion.current.id)
  }

  const reiniciar = () => {
    pedido.current++
    setEtapa('foto')
    setVista(null)
    setAviso(null)
    setOcupado(false)
  }

  return (
    <div className="space-y-6">
      <CabeceraNudos titulo={esPrueba ? 'Medir una sutura de prueba' : 'Medir tu sutura con una foto'}>
        <p>
          Separación entre puntos, distancia al borde y alineación, a partir de una foto con la{' '}
          <Link to="/nudos-y-suturas/marcador" className="text-quirofano-600 underline">tarjeta impresa</Link>. La foto no sale de tu dispositivo.
        </p>
      </CabeceraNudos>

      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Medición en prueba: todavía falta compararla con una regla en 20 suturas. Hasta entonces muestra medidas, sin puntaje.{' '}
        <Link to="/nudos-y-suturas/validacion" className="underline">Ver las pruebas</Link>
      </p>

      <div ref={cima} className="scroll-mt-28" />
      {aviso && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{etapa === 'foto' && <strong>No se pudo medir. </strong>}{aviso}</p>}

      {etapa === 'foto' && (
        <section className="space-y-5">
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-quirofano-800">Técnica</span>
            <select value={tecnica} onChange={(e) => setQ({ tecnica: e.target.value, ...(esPrueba ? { prueba: '1' } : {}) })} className="rounded-lg border border-quirofano-200 bg-white px-3 py-2">
              {tecnicas.filter((t) => MEDIBLES.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <span className="text-xs text-acero">Las demás técnicas todavía no se miden con foto.</span>
          </label>
          <LineaControl valor={linea} onCambio={setLinea} />
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Apoya la tarjeta plana, con la sutura dentro de la ventana y a la misma altura.</li>
            <li>Aparta los cabos de hilo para que no tapen las cuatro marcas negras.</li>
            <li>Toma la foto desde arriba, con el celular paralelo a la tarjeta y buena luz, sin flash.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <label className={`${principal} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-quirofano-600 ${ocupado ? 'pointer-events-none opacity-60' : ''}`}>
              {ocupado ? 'Buscando la tarjeta…' : 'Tomar o elegir una foto'}
              <input
                type="file"
                accept="image/*"
                disabled={ocupado}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void abrir(f, false)
                }}
              />
            </label>
            {!esPrueba && <button type="button" disabled={ocupado} onClick={() => void abrirEjemplo()} className={secundario}>Probar con una imagen de ejemplo</button>}
            <Link to="/nudos-y-suturas/marcador" className="text-sm text-quirofano-600 underline">Necesito la tarjeta</Link>
          </div>
        </section>
      )}

      {vista && etapa !== 'foto' && (
        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <EditorPuntadas
            vista={vista}
            herida={herida}
            puntadas={puntadas}
            modo={etapa === 'herida' ? 'herida' : etapa === 'puntadas' ? 'puntadas' : 'fijo'}
            onHerida={setHerida}
            onPuntadas={setPuntadas}
          />
          <div className="space-y-4">
            {ejemplo && <p className="text-xs text-acero">Imagen de ejemplo generada por computadora, no es una sutura real.</p>}
            {etapa === 'herida' && (
              <>
                <h2 className="text-lg font-semibold text-quirofano-900">1. Marca la herida</h2>
                <p className="text-sm text-slate-700">Lleva los dos extremos de la línea verde a los extremos de la herida. Si la herida es curva, agrega un punto en el medio.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={buscar} className={principal}>Buscar las puntadas</button>
                  <button type="button" onClick={agregarQuiebre} className={secundario}>Agregar un punto</button>
                </div>
              </>
            )}
            {etapa === 'puntadas' && (
              <>
                <h2 className="text-lg font-semibold text-quirofano-900">2. Corrige las puntadas</h2>
                <p className="text-sm text-slate-700">
                  La web propuso {puntadas.length === 1 ? '1 puntada' : `${puntadas.length} puntadas`}. Revisa que cada círculo esté justo donde el hilo entra en la piel: los cabos y el nudo
                  pueden confundirla. Las medidas salen de estos puntos.
                </p>
                {malas > 0 && <p role="alert" className="text-sm text-rose-700">Hay {malas === 1 ? 'una puntada' : `${malas} puntadas`} con los dos puntos del mismo lado de la herida. Corrígela o bórrala.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={m.puntadas.length === 0 || malas > 0} onClick={confirmar} className={principal}>Los puntos están bien</button>
                  <button type="button" onClick={agregarPuntada} className={secundario}>Agregar una puntada</button>
                  <button type="button" onClick={() => { setEtapa('herida'); setAviso(null) }} className={secundario}>Volver a la herida</button>
                </div>
              </>
            )}
            {(etapa === 'regla' || etapa === 'resultado') && (
              <div className="flex flex-wrap gap-2">
                {etapa === 'resultado' && !esPrueba && <button type="button" onClick={() => setEtapa('puntadas')} className={secundario}>Corregir los puntos</button>}
                <button type="button" onClick={reiniciar} className={secundario}>Medir otra foto</button>
              </div>
            )}
            {linea === null && etapa !== 'herida' && <p className="text-xs text-amber-800">No anotaste cuánto mide la línea de 100 mm: se supone que la hoja se imprimió en tamaño real.</p>}
            {(etapa === 'herida' || etapa === 'puntadas') && <button type="button" onClick={reiniciar} className="text-sm text-quirofano-600 underline">Usar otra foto</button>}
          </div>
        </section>
      )}

      {etapa === 'regla' && (
        <FormularioRegla
          m={m}
          tecnica={tecnica}
          onListo={(ok) => {
            setGuardado(ok)
            setEtapa('resultado')
          }}
        />
      )}
      {etapa === 'resultado' && (
        <section className="space-y-4" aria-label="Medidas">
          <h2 className="text-lg font-semibold text-quirofano-900">Medidas de tu sutura</h2>
          {esPrueba && !ejemplo && (
            <p role="status" className={`rounded-xl px-4 py-3 text-sm ${guardado ? 'bg-quirofano-50 text-quirofano-900' : 'bg-rose-50 text-rose-800'}`}>
              {guardado ? 'Prueba guardada en este dispositivo. ' : 'Este navegador no dejó guardar la prueba. '}
              <Link to="/nudos-y-suturas/validacion" className="underline">Ver la comparación con la regla</Link>
            </p>
          )}
          <Resultado m={m} />
          {!esPrueba && !ejemplo && <p className="text-sm text-slate-700">Estas medidas, sin la foto, quedaron en <Link to="/progreso" className="text-quirofano-600 underline">Mi progreso</Link>.</p>}
        </section>
      )}
    </div>
  )
}
