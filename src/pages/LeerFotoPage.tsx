import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import PestanasAgujas from '../components/PestanasAgujas'
import SimboloPunta from '../components/SimboloPunta'
import { hilos, lexicoEnvases } from '../content'
import { enlaceAguja } from '../content/enlaces'
import { diasTexto } from '../content/formato'
import { FORMAS, NOMBRE_ESTRUCTURA, NOMBRE_FORMA, NOMBRE_PUNTA, ParametrosAguja, PUNTAS } from '../content/schema'
import { GRUPOS_CAMPOS, TEXTO_CAMPO } from '../envase/campos'
import { CALIBRES_USP, interpretar, vencido, type Campo, type Dato, type Lectura } from '../envase/interpretar'
import { crearLector, type Avance } from '../envase/lector'
import type { Foto, LineaLeida } from '../envase/ocr'
import { ErrorFoto } from '../medicion/archivo'
import { abrirFoto } from '../medicion/foto'

const Viewer3D = lazy(() => import('../three/Viewer3D'))
const NeedleMesh = lazy(() => import('../three/NeedleMesh'))

const EJEMPLO = `${import.meta.env.BASE_URL}ejemplos/envase-vicryl.jpg`
const principal = 'cursor-pointer rounded-full bg-quirofano-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800 focus-within:ring-2 focus-within:ring-amber-400 focus-within:ring-offset-2'
const secundario = 'cursor-pointer rounded-full bg-white px-4 py-2.5 text-sm text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50 focus-within:ring-2 focus-within:ring-amber-400'

type Estado =
  | { fase: 'inicio' }
  | { fase: 'leyendo'; avance: Avance | null }
  | { fase: 'listo'; lineas: LineaLeida[]; lectura: Lectura }
  | { fase: 'error'; texto: string }

const SIN_LECTURA: Lectura = { datos: {}, avisos: [] }

export default function LeerFotoPage() {
  const [estado, setEstado] = useState<Estado>({ fase: 'inicio' })
  const [vista, setVista] = useState<{ url: string; ancho: number; alto: number } | null>(null)
  const [correcciones, setCorrecciones] = useState<Partial<Record<Campo, string>>>({})
  const [activo, setActivo] = useState<Campo | null>(null)
  const lector = useRef<ReturnType<typeof crearLector> | null>(null)
  const turno = useRef(0)

  useEffect(() => () => lector.current?.cerrar(), [])
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista.url) }, [vista])

  async function leer(archivo: Blob) {
    const mio = ++turno.current
    const vigente = () => turno.current === mio
    // Si había otra foto leyéndose, se abandona.
    if (estado.fase === 'leyendo') {
      lector.current?.cerrar()
      lector.current = null
    }
    setCorrecciones({})
    setActivo(null)
    setVista(null)
    setEstado({ fase: 'leyendo', avance: null })
    let foto: Foto
    try {
      foto = await abrirFoto(archivo)
    } catch (e) {
      if (vigente()) setEstado({ fase: 'error', texto: e instanceof ErrorFoto ? e.message : 'No pudimos abrir esta foto. Prueba con otra.' })
      return
    }
    if (!vigente()) return
    setVista({ url: URL.createObjectURL(archivo), ancho: foto.width, alto: foto.height })
    try {
      lector.current ??= crearLector()
      const lineas = await lector.current.leer(foto, (avance) => { if (vigente()) setEstado({ fase: 'leyendo', avance }) })
      if (vigente()) setEstado({ fase: 'listo', lineas, lectura: interpretar(lineas) })
    } catch {
      if (vigente()) {
        setEstado({ fase: 'error', texto: 'No pude leer la foto. La primera vez hace falta conexión para descargar el lector. Vuelve a intentarlo o completa los datos a mano.' })
      }
    }
  }

  function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // así se puede volver a elegir la misma foto
    if (archivo) void leer(archivo)
  }

  async function ejemplo() {
    try {
      const r = await fetch(EJEMPLO)
      if (!r.ok) throw new Error()
      await leer(await r.blob())
    } catch {
      setEstado({ fase: 'error', texto: 'No pude descargar la foto de ejemplo.' })
    }
  }

  const lectura = estado.fase === 'listo' ? estado.lectura : SIN_LECTURA
  const lineas = estado.fase === 'listo' ? estado.lineas : []
  const valor = (c: Campo) => correcciones[c] ?? lectura.datos[c]?.valor ?? ''
  const senaladas = new Set(activo ? lectura.datos[activo]?.lineas : undefined)
  const usadas = new Set(Object.values(lectura.datos).flatMap((d) => d.lineas))
  const termino = estado.fase === 'listo' || estado.fase === 'error'

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-medium text-quirofano-600">Módulo 1 · Agujas y envases</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">Leer un envase con foto</h1>
        <p className="max-w-3xl text-slate-700">
          Sube la foto del envase de un hilo. La web lee el texto, reconoce el hilo y la aguja, y te explica cada dato.
        </p>
        <PestanasAgujas />
      </header>

      <section aria-label="Elegir la foto" className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5">
        <div className="flex flex-wrap gap-2">
          <label className={principal}>
            {vista ? 'Subir otra foto' : 'Subir una foto'}
            <input type="file" accept="image/*" onChange={elegir} className="sr-only" />
          </label>
          <label className={secundario}>
            Tomar la foto ahora
            <input type="file" accept="image/*" capture="environment" onChange={elegir} className="sr-only" />
          </label>
          {!vista && <button type="button" className={secundario} onClick={() => void ejemplo()}>Probar con un ejemplo</button>}
        </div>
        {!vista && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Acerca la cámara hasta que el envase llene la foto y las letras se vean nítidas.</li>
            <li>Inclina un poco el envase para que la luz no se refleje sobre el texto.</li>
            <li>Fotografía un solo envase, por el lado que tiene los datos.</li>
          </ul>
        )}
        <p className="text-xs text-acero">
          La foto se lee en tu dispositivo y no se envía a ningún lado. La primera vez se descarga el lector (unos 20 MB).
        </p>
      </section>

      {estado.fase === 'leyendo' && <Progreso avance={estado.avance} />}
      {estado.fase === 'error' && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{estado.texto}</p>}

      {(vista || termino) && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4 lg:sticky lg:top-28 lg:self-start">
            {vista && (
              <figure className="space-y-2">
                <div className="relative mx-auto max-h-[70vh] overflow-hidden rounded-xl bg-slate-100" style={{ aspectRatio: `${vista.ancho} / ${vista.alto}`, maxWidth: `${(70 * vista.ancho) / vista.alto}vh` }}>
                  <img src={vista.url} alt="La foto del envase que elegiste" className="absolute inset-0 h-full w-full" />
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
                    {lineas.map((l, i) => (usadas.has(i) || senaladas.has(i)) && (
                      <polygon
                        key={i}
                        points={l.esquinas.map((p) => p.join(',')).join(' ')}
                        vectorEffect="non-scaling-stroke"
                        fill={senaladas.has(i) ? '#fbbf24' : 'none'}
                        fillOpacity={0.3}
                        stroke={senaladas.has(i) ? '#f59e0b' : '#1f7a68'}
                        strokeWidth={senaladas.has(i) ? 3 : 1.5}
                      />
                    ))}
                  </svg>
                </div>
                {estado.fase === 'listo' && usadas.size > 0 && (
                  <figcaption className="text-xs text-acero">En verde, de dónde salió cada dato. Toca un dato de la lista para resaltarlo.</figcaption>
                )}
              </figure>
            )}
            {lineas.length > 0 && (
              <details className="rounded-xl bg-white p-3 text-sm ring-1 ring-quirofano-100">
                <summary className="cursor-pointer font-medium text-quirofano-800">Ver todo el texto leído</summary>
                <ul className="mt-2 max-h-60 space-y-0.5 overflow-y-auto font-mono text-xs break-words text-slate-700">
                  {lineas.map((l, i) => <li key={i}>{l.texto}</li>)}
                </ul>
              </details>
            )}
          </div>

          {termino && (
            <div className="min-w-0 space-y-4">
              {estado.fase === 'listo' && <Encabezado lectura={lectura} />}
              <Resumen valor={valor} />
              {GRUPOS_CAMPOS.map((g) => (
                <section key={g.titulo} className="rounded-2xl border border-quirofano-100 bg-white p-4 sm:p-5">
                  <h2 className="font-semibold text-quirofano-900">{g.titulo}</h2>
                  <ul className="mt-2 divide-y divide-quirofano-50">
                    {g.campos.map((c) => (
                      <FilaCampo
                        key={c}
                        campo={c}
                        dato={lectura.datos[c]}
                        valor={valor(c)}
                        corregido={correcciones[c] !== undefined && correcciones[c] !== (lectura.datos[c]?.valor ?? '')}
                        activo={activo === c}
                        activar={() => setActivo(c)}
                        cambiar={(v) => setCorrecciones((p) => ({ ...p, [c]: v }))}
                      />
                    ))}
                  </ul>
                </section>
              ))}
              <div className="flex flex-wrap items-center gap-2 text-xs text-acero">
                <EstadoRevision revision={lexicoEnvases.revision} />
                <span>Herramienta para estudiar. Antes de usar un hilo en un paciente, lee siempre el envase.</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Progreso({ avance }: { avance: Avance | null }) {
  const p = Math.round((avance?.parte ?? 0) * 100)
  const texto = !avance ? 'Abriendo la foto…'
    : avance.fase === 'descarga' ? (p < 100 ? 'Descargando el lector (solo la primera vez)…' : 'Preparando el lector…')
    : p === 0 ? 'Buscando el texto en la foto…' : 'Leyendo el texto…'
  return (
    <div className="space-y-2 rounded-2xl border border-quirofano-100 bg-white p-5">
      <p role="status" className="text-sm font-medium text-quirofano-900">{texto}</p>
      <div role="progressbar" aria-label={texto} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-quirofano-100">
        <div className="h-full rounded-full bg-quirofano-600 transition-[width]" style={{ width: `${p}%` }} />
      </div>
    </div>
  )
}

function Encabezado({ lectura }: { lectura: Lectura }) {
  const n = Object.keys(lectura.datos).length
  return (
    <div role="status" className="space-y-2">
      <p className={`rounded-xl px-4 py-3 text-sm ${n === 0 ? 'bg-amber-50 text-amber-900' : 'bg-quirofano-50 text-quirofano-900'}`}>
        {n === 0
          ? 'No reconocí ningún dato en esta foto. Prueba con otra más cercana y sin reflejos, o completa los datos a mano.'
          : `Reconocí ${n === 1 ? 'un dato' : `${n} datos`}. La lectura automática se equivoca a veces: compara cada uno con el envase y corrígelo si hace falta.`}
      </p>
      {lectura.avisos.map((a) => <p key={a} className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{a}</p>)}
    </div>
  )
}

/** El diámetro del alambre no figura en el envase: se dibuja uno proporcionado al largo. */
const diametroAproximado = (largoMm: number) => Math.round(Math.min(1, Math.max(0.15, largoMm * 0.025)) * 100) / 100

/** Qué hilo y qué aguja son, con lo que se sabe hasta ahora. Cambia al corregir un dato. */
function Resumen({ valor }: { valor: (c: Campo) => string }) {
  const hilo = hilos.find((h) => h.id === valor('hilo'))
  const [hoy] = useState(() => new Date())
  const caducado = vencido(valor('caducidad'), hoy)
  const largo = Number(valor('largoAguja').replace(',', '.'))
  const aguja = ParametrosAguja.safeParse({
    forma: valor('curvatura'), largoMm: largo, diametroMm: diametroAproximado(largo || 0), punta: valor('punta'),
  })
  const titulo = [hilo?.nombre ?? valor('hilo'), valor('usp')].filter(Boolean).join(' ')
  if (!titulo && !aguja.success && caducado === null) return null

  return (
    <section aria-label="Resumen del envase" className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-4 sm:p-5">
      {titulo && (
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-quirofano-900">{titulo}</h2>
          {hilo && (
            <>
              <p className="text-sm font-medium text-quirofano-600">
                {[hilo.absorbible ? 'Absorbible' : 'No absorbible', NOMBRE_ESTRUCTURA[hilo.estructura], ...(hilo.absorcionDias ? [`Absorción completa: ${diasTexto(hilo.absorcionDias)}`] : [])].join(' · ')}
              </p>
              <p className="text-sm text-slate-700">{hilo.resumen}</p>
            </>
          )}
          {!hilo && valor('hilo') && <p className="text-sm text-slate-700">Todavía no hay una ficha de este material.</p>}
        </div>
      )}
      {caducado !== null && (
        <p className={`rounded-xl px-3 py-2 text-sm ${caducado ? 'bg-rose-50 text-rose-800' : 'bg-quirofano-50 text-quirofano-900'}`}>
          {caducado ? `Según esta fecha (${valor('caducidad')}), el envase está vencido: no se usa en pacientes.` : `Según esta fecha (${valor('caducidad')}), no está vencido.`}
        </p>
      )}
      {aguja.success && (
        <div className="space-y-2">
          <div className="relative h-56 overflow-hidden rounded-xl bg-[#eef3f1]">
            <div className="pointer-events-none absolute top-2 left-2 z-10"><SimboloPunta punta={aguja.data.punta} /></div>
            <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</div>}>
              <Viewer3D etiqueta={`Aguja del envase: ${NOMBRE_FORMA[aguja.data.forma]}, ${largo} mm, ${NOMBRE_PUNTA[aguja.data.punta]}`}>
                <NeedleMesh parametros={aguja.data} />
              </Viewer3D>
            </Suspense>
          </div>
          <p className="text-xs text-acero">La aguja del envase, según los datos de abajo. El grosor es aproximado, porque el envase no lo dice.</p>
        </div>
      )}
      {!aguja.success && valor('largoAguja') && (!valor('curvatura') || !valor('punta')) && (
        <p className="rounded-xl bg-quirofano-50 px-3 py-2 text-sm text-quirofano-900">
          Para ver la aguja en 3D falta indicar {[!valor('curvatura') && 'la curvatura', !valor('punta') && 'la punta'].filter(Boolean).join(' y ')}. Búscalo en el dibujo del envase y elígelo abajo.
        </p>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {hilo && <Link to={`/hilos?hilo=${hilo.id}`} className="rounded-full bg-quirofano-900 px-4 py-2 text-sm font-medium text-white hover:bg-quirofano-800">Ver la ficha del hilo</Link>}
        {aguja.success && <Link to={enlaceAguja(aguja.data)} className={secundario}>Abrir la aguja en 3D</Link>}
      </div>
    </section>
  )
}

const OPCIONES: Partial<Record<Campo, [string, string][]>> = {
  hilo: hilos.map((h) => [h.id, h.nombre]),
  usp: CALIBRES_USP.map((u) => [u, u]),
  curvatura: FORMAS.map((f) => [f, NOMBRE_FORMA[f]]),
  punta: PUNTAS.map((p) => [p, NOMBRE_PUNTA[p]]),
  esterilizacion: [['EO', 'EO (óxido de etileno)'], ['R', 'R (radiación)']],
}

interface FilaProps {
  campo: Campo
  dato?: Dato
  valor: string
  corregido: boolean
  activo: boolean
  activar: () => void
  cambiar: (v: string) => void
}

function FilaCampo({ campo, dato, valor, corregido, activo, activar, cambiar }: FilaProps) {
  const t = TEXTO_CAMPO[campo]
  const id = `campo-${campo}`
  const opciones = OPCIONES[campo]
  const control = 'w-full min-w-0 rounded-lg border border-quirofano-200 bg-white px-2 py-1.5 text-base sm:text-sm'
  const [etiqueta, color] = corregido ? ['Lo pusiste tú', 'bg-sky-50 text-sky-800']
    : !dato ? ['No lo leí', 'bg-slate-100 text-slate-600']
    : dato.origen === 'leido' ? ['Leído', 'bg-quirofano-100 text-quirofano-800']
    : ['Deducido', 'bg-amber-50 text-amber-800']
  return (
    <li className={`-mx-2 space-y-1.5 rounded-lg px-2 py-3 ${activo ? 'bg-amber-50/60' : ''}`} onClick={activar}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-quirofano-900">{t.nombre}</label>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${color}`}>{etiqueta}</span>
      </div>
      <div className="flex items-center gap-2">
        {opciones ? (
          <select id={id} value={valor} onFocus={activar} onChange={(e) => cambiar(e.target.value)} className={control}>
            <option value="">Sin dato</option>
            {valor && !opciones.some(([v]) => v === valor) && <option value={valor}>{valor}</option>}
            {opciones.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        ) : (
          <input
            id={id} value={valor} onFocus={activar} onChange={(e) => cambiar(e.target.value)} className={control}
            placeholder={campo === 'caducidad' || campo === 'fabricacion' ? 'AAAA-MM' : undefined}
            inputMode={t.unidad || campo === 'metrico' ? 'decimal' : undefined}
            autoComplete="off"
          />
        )}
        {t.unidad && <span className="text-sm text-acero">{t.unidad}</span>}
      </div>
      <p className="text-xs text-slate-600">
        {!corregido && dato?.nota && <strong className="font-medium">{dato.nota} </strong>}
        {valor ? t.explicacion : t.buscar}
      </p>
    </li>
  )
}
