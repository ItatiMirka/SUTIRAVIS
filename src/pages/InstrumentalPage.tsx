import { lazy, Suspense, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import Pestanas from '../components/Pestanas'
import { instrumentos, urlCommons } from '../content'
import {
  ESPECIALIDADES,
  FUNCIONES,
  NOMBRE_DEDO,
  NOMBRE_ESPECIALIDAD,
  NOMBRE_FUNCION,
  TEXTO_FUNCION,
  type FichaInstrumento,
  type HojaBisturi,
} from '../content/schema'
import { COLOR_DEDO, LETRA_DEDO } from '../data/dedos'
import { anclaDeCerca, aperturaInicialDe, movimientoDe } from '../data/instrumental'
import { PESTANAS_INSTRUMENTAL } from '../data/secciones'
import type { ControlApertura } from '../three/InstrumentoMesh'

/** Los instrumentos planos se miran desde arriba; las pinzas, en diagonal para ver la cara de las ramas y cómo se abren. */
const CAMARA: Record<FichaInstrumento['modelo']['tipo'], [number, number, number]> = {
  anillas: [0, 42, 26],
  bisturi: [0, 42, 26],
  pinza: [50, 270, 250],
  resorte: [50, 270, 250],
  separador: [100, 260, 300],
  mango: [6, 20, 32],
  // Los fórceps se reconocen por el ángulo de sus picos: se miran más de costado.
  forceps: [12, 26, 34],
  jeringa: [0, 24, 30],
  canula: [0, 26, 30],
  bloque: [14, 16, 32],
  // Estos no descansan en el centro de la escena: la cámara arranca lejos para que la dirección sea la escrita.
  especulo: [110, 160, 320],
  cono: [140, 160, 320],
  pistola: [60, 100, 360],
  obstetrico: [100, 300, 300],
  marco: [120, 340, 260],
  muelle: [80, 300, 260],
  martillo: [100, 240, 300],
  sierra: [0, 400, 220],
  laparoscopico: [60, 120, 360],
  endoscopia: [60, 180, 320],
  sonda: [0, 380, 220],
  'via-aerea': [120, 200, 320],
  aparato: [40, 260, 280],
  tubo: [0, 360, 240],
  pieza: [40, 300, 260],
}

// El motor 3D se descarga solo al abrir un visor.
const Viewer3D = lazy(() => import('../three/Viewer3D'))
const InstrumentoMesh = lazy(() => import('../three/InstrumentoMesh'))

export function CabeceraInstrumental({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <header className="space-y-3">
      <p className="text-sm font-medium text-quirofano-600">Módulo 4 · Instrumental</p>
      <h1 className="text-2xl font-semibold text-quirofano-900">{titulo}</h1>
      <div className="max-w-3xl text-slate-700">{children}</div>
      <Pestanas items={PESTANAS_INSTRUMENTAL} />
    </header>
  )
}

interface VisorProps {
  ficha: FichaInstrumento
  partes?: boolean
  parteActiva?: number | null
  onParte?: (i: number) => void
  toma?: string | null
  hoja?: HojaBisturi
  cerca?: string | null
  control: React.RefObject<ControlApertura>
  alto?: string
  etiqueta?: string
}

/** El espéculo nasal se abre hacia los lados: se mira desde arriba. */
function camaraDe({ modelo }: FichaInstrumento): [number, number, number] {
  if (modelo.tipo === 'aparato' && modelo.forma === 'grapadora') return [60, 90, 340]
  if (modelo.tipo === 'tubo' && modelo.forma === 'mascarilla-laringea') return [130, 250, 260]
  if (modelo.tipo === 'pieza') {
    if (modelo.forma === 'pinard') return [240, 140, 260]
    if (modelo.forma === 'sims') return [190, 150, 300]
    if (modelo.forma === 'grapa-dique') return [200, 220, 260]
    if (modelo.forma === 'perforador-dique') return [70, 150, 340]
    if (modelo.forma === 'amniotomo' || modelo.forma === 'ameu') return [50, 140, 340]
  }
  if (modelo.tipo === 'via-aerea' && modelo.forma === 'traqueostomia') return [150, 110, 320]
  return modelo.tipo === 'especulo' && modelo.forma === 'nasal' ? [90, 300, 180] : CAMARA[modelo.tipo]
}

/** Los instrumentos largos y finos se acercan más; los altos necesitan aire arriba y abajo. */
function margenDe({ modelo }: FichaInstrumento): number {
  switch (modelo.tipo) {
    case 'bloque':
      return 1.35
    case 'especulo':
    case 'via-aerea':
      return 1.1
    case 'tubo':
      return modelo.forma === 'mascarilla-laringea' ? 1.05 : 0.6
    case 'pieza':
      return ['amniotomo', 'ameu', 'mathieu', 'portagrapas'].includes(modelo.forma) ? 0.68 : modelo.forma === 'grapa-dique' || modelo.forma === 'sims' ? 1.05 : 0.85
    case 'aparato':
      return modelo.forma === 'anoscopio' ? 1.15 : 0.7
    case 'laparoscopico':
    case 'endoscopia':
    case 'sonda':
    case 'mango':
    case 'canula':
    case 'pinza':
    case 'bisturi':
    case 'resorte':
      return 0.62
    case 'anillas':
    case 'forceps':
      return modelo.largoMm < 100 ? 0.82 : 0.72
    default:
      return 0.85
  }
}

/** Visor 3D de un instrumento. Se reutiliza en «Reconócelo». */
export function VisorInstrumento({ ficha, partes = false, parteActiva = null, onParte, toma = null, hoja, cerca = null, control, alto = 'h-[42vh] min-h-[280px]', etiqueta }: VisorProps) {
  // En una pantalla angosta los instrumentos largos necesitan más margen para no cortarse.
  const margen = window.matchMedia('(max-width: 640px)').matches ? 1.15 : margenDe(ficha)
  return (
    <div className={`${alto} overflow-hidden rounded-2xl border border-quirofano-100 bg-[radial-gradient(ellipse_at_50%_35%,#f7faf9_0%,#e2eae7_65%,#ccd9d4_100%)]`}>
      <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</div>}>
        <Viewer3D etiqueta={etiqueta ?? `${ficha.nombre} en 3D`} margen={margen} distanciaMax={600} estudio={ficha.modelo.largoMm} camara={camaraDe(ficha)}>
          <InstrumentoMesh ficha={ficha} control={control} partes={partes} parteActiva={parteActiva} onParte={onParte} toma={toma} hoja={hoja} cerca={cerca} />
        </Viewer3D>
      </Suspense>
    </div>
  )
}

export default function InstrumentalPage() {
  const [q, setQ] = useSearchParams()
  const ficha = instrumentos.find((i) => i.id === q.get('instrumento')) ?? instrumentos[0]
  const vista: Vista = q.get('vista') === 'especialidad' ? 'especialidad' : 'categoria'

  return (
    <div className="space-y-6">
      <CabeceraInstrumental titulo="Instrumental quirúrgico">
        <p>
          Cada instrumento en 3D, con sus partes numeradas, su apertura animada y dónde va cada dedo para tomarlo bien.
          El modelo lo construye el código a partir de sus medidas: es un esquema fiel en forma y proporción, no una foto.
        </p>
      </CabeceraInstrumental>

      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <NavInstrumentos
          actual={ficha.id}
          vista={vista}
          elegir={(id) => setQ(vista === 'especialidad' ? { instrumento: id, vista } : { instrumento: id })}
          cambiarVista={(v) => setQ(v === 'especialidad' ? { instrumento: ficha.id, vista: v } : { instrumento: ficha.id })}
        />

        {/* La clave reinicia el visor y los controles al cambiar de instrumento. */}
        <Detalle key={ficha.id} ficha={ficha} />
      </div>
    </div>
  )
}

/** Fotografía real al lado del 3D, con su atribución (o un aviso mientras no la hay). */
function FotoInstrumento({ ficha }: { ficha: FichaInstrumento }) {
  const f = ficha.foto
  if (!f) {
    return (
      <div className="rounded-xl border border-dashed border-quirofano-200 px-3 py-4 text-center text-xs text-acero">
        Fotografía real: en preparación.
      </div>
    )
  }
  return (
    <figure className="space-y-1.5">
      <a href={f.paginaUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl bg-[#eef3f1]">
        <img
          src={urlCommons(f.archivo, 500)}
          width={f.ancho}
          height={f.alto}
          alt={`Fotografía de ${ficha.nombre}`}
          loading="lazy"
          className="h-auto max-h-64 w-full object-contain"
        />
      </a>
      <figcaption className="text-[11px] leading-snug text-acero">
        Foto: {f.autoria} ·{' '}
        {f.licenciaUrl ? <a href={f.licenciaUrl} target="_blank" rel="noreferrer" className="underline">{f.licencia}</a> : f.licencia}, vía Wikimedia Commons
      </figcaption>
    </figure>
  )
}

type Vista = 'categoria' | 'especialidad'

interface Seccion {
  id: string
  titulo: string
  texto?: string
  items: FichaInstrumento[]
}

/** Secciones de la lista: por categoría (lo que hace el instrumento) o por especialidad. */
function secciones(vista: Vista): Seccion[] {
  const l: Seccion[] =
    vista === 'categoria'
      ? FUNCIONES.map((f) => ({ id: f, titulo: NOMBRE_FUNCION[f], texto: TEXTO_FUNCION[f], items: instrumentos.filter((i) => i.funcion === f) }))
      : ESPECIALIDADES.map((e) => ({ id: e, titulo: NOMBRE_ESPECIALIDAD[e], items: instrumentos.filter((i) => i.especialidades.includes(e)) }))
  // Solo se muestran las secciones que ya tienen instrumentos.
  return l.filter((x) => x.items.length > 0)
}

/** Una especialidad con muchos instrumentos se divide por lo que hacen. */
function subsecciones(vista: Vista, items: FichaInstrumento[]): Seccion[] {
  if (vista === 'categoria' || items.length <= 12) return [{ id: 'todos', titulo: '', items }]
  return FUNCIONES.map((f) => ({ id: f, titulo: NOMBRE_FUNCION[f], items: items.filter((i) => i.funcion === f) })).filter((x) => x.items.length > 0)
}

const NOMBRE_VISTA: Record<Vista, string> = { categoria: 'Por categoría', especialidad: 'Por especialidad' }

function NavInstrumentos({ actual, vista, elegir, cambiarVista }: { actual: string; vista: Vista; elegir: (id: string) => void; cambiarVista: (v: Vista) => void }) {
  return (
    <nav aria-label="Instrumentos" className="space-y-3 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
      <div role="group" aria-label="Ordenar la lista" className="grid grid-cols-2 gap-1 rounded-xl bg-quirofano-50 p-1">
        {(['categoria', 'especialidad'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={vista === v}
            onClick={() => cambiarVista(v)}
            className={`rounded-lg px-2 py-1.5 text-xs font-semibold tracking-wide uppercase transition-colors ${
              vista === v ? 'bg-white text-quirofano-900 shadow-sm' : 'text-acero hover:text-quirofano-900'
            }`}
          >
            {NOMBRE_VISTA[v]}
          </button>
        ))}
      </div>
      <p className="text-xs text-acero">{instrumentos.length} instrumentos</p>
      {secciones(vista).map((sec) => (
        <details key={`${vista}-${sec.id}`} open={sec.items.some((i) => i.id === actual) || undefined} className="group rounded-xl bg-white ring-1 ring-quirofano-100">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2">
            <span className="text-sm font-semibold text-quirofano-900">{sec.titulo}</span>
            <span className="rounded-full bg-quirofano-50 px-2 text-xs text-quirofano-700">{sec.items.length}</span>
          </summary>
          {sec.texto && <p className="px-3 pb-1 text-xs text-acero">{sec.texto}</p>}
          {subsecciones(vista, sec.items).map((sub) => (
            <div key={sub.id} className="px-2 pb-2">
              {sub.titulo && <h3 className="px-1 pt-1 pb-1.5 text-xs font-semibold text-acero lg:px-3">{sub.titulo}</h3>}
              <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
                {sub.items.map((i) => (
                  <li key={i.id}>
                    <button
                      type="button"
                      aria-current={i.id === actual ? 'true' : undefined}
                      onClick={() => elegir(i.id)}
                      className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                        i.id === actual ? 'bg-quirofano-900 text-white' : 'bg-white text-slate-700 ring-1 ring-quirofano-100 hover:bg-quirofano-50 lg:ring-0'
                      }`}
                    >
                      {i.nombre}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      ))}
    </nav>
  )
}

function Detalle({ ficha }: { ficha: FichaInstrumento }) {
  const movimiento = movimientoDe(ficha.modelo)
  const control = useRef<ControlApertura>({ valor: aperturaInicialDe(ficha.modelo), animar: false })
  const [apertura, setApertura] = useState(aperturaInicialDe(ficha.modelo))
  const [animar, setAnimar] = useState(false)
  const [partes, setPartes] = useState(true)
  const [parteActiva, setParteActiva] = useState<number | null>(null)
  const [toma, setToma] = useState<string | null>(null)
  const [hoja, setHoja] = useState<HojaBisturi | undefined>(ficha.modelo.tipo === 'bisturi' ? ficha.modelo.hoja : undefined)
  const [deCerca, setDeCerca] = useState(false)
  const puntaDeCerca = anclaDeCerca(ficha)
  const tomaActual = ficha.tomas.find((t) => t.id === toma) ?? null

  const mover = (v: number) => {
    control.current.valor = v
    control.current.animar = false
    setAnimar(false)
    setApertura(v)
  }
  const alternarAnimacion = () => {
    const nuevo = !animar
    control.current.animar = nuevo
    setAnimar(nuevo)
    if (!nuevo) setApertura(control.current.valor)
  }

  return (
    <section className="min-w-0 space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1fr_290px]">
        <div className="space-y-3">
          <VisorInstrumento
            ficha={ficha}
            control={control}
            partes={partes}
            parteActiva={parteActiva}
            onParte={(i) => setParteActiva(i === parteActiva ? null : i)}
            toma={toma}
            hoja={hoja}
            cerca={deCerca ? puntaDeCerca : null}
          />

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-quirofano-100 bg-white px-4 py-3 text-sm">
            {movimiento && (
              <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-3">
                <label htmlFor="apertura" className="shrink-0 text-acero">{movimiento}</label>
                <input
                  id="apertura"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={apertura}
                  disabled={animar}
                  onChange={(e) => mover(Number(e.target.value))}
                  className="min-w-24 flex-1 accent-quirofano-600"
                />
                <button
                  type="button"
                  onClick={alternarAnimacion}
                  className="shrink-0 rounded-full bg-quirofano-600 px-3 py-1 text-white hover:bg-quirofano-800"
                >
                  {animar ? 'Pausar' : 'Animar'}
                </button>
              </div>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={partes} onChange={(e) => setPartes(e.target.checked)} className="accent-quirofano-600" />
              Partes
            </label>
            {puntaDeCerca && (
              <button
                type="button"
                aria-pressed={deCerca}
                onClick={() => setDeCerca(!deCerca)}
                className={`shrink-0 rounded-full px-3 py-1 ring-1 ${deCerca ? 'bg-quirofano-900 text-white ring-quirofano-900' : 'text-quirofano-700 ring-quirofano-200 hover:bg-quirofano-50'}`}
              >
                {deCerca ? 'Ver entero' : 'Ver la punta de cerca'}
              </button>
            )}
            <label className="flex items-center gap-2">
              <span className="text-acero">Toma</span>
              <select
                value={toma ?? ''}
                onChange={(e) => setToma(e.target.value || null)}
                className="rounded-lg border border-quirofano-200 bg-white px-2 py-1"
              >
                <option value="">Ninguna</option>
                {ficha.tomas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
            </label>
            {ficha.modelo.tipo === 'bisturi' && (
              <div className="flex items-center gap-1.5" role="group" aria-label="Hoja">
                <span className="text-acero">Hoja</span>
                {ficha.modelo.hojasCompatibles.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={h === hoja}
                    onClick={() => setHoja(h)}
                    className={`rounded-full px-2.5 py-0.5 ${h === hoja ? 'bg-quirofano-900 text-white' : 'ring-1 ring-quirofano-200 hover:bg-quirofano-50'}`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-acero">Gira el modelo con un dedo y acércalo con dos. Toca un número para ver el nombre de la parte.</p>
        </div>

        <aside className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-5 text-sm">
          <FotoInstrumento ficha={ficha} />
          <div>
            <h2 className="font-semibold text-quirofano-900">Partes</h2>
            <ol className="mt-2 space-y-1.5">
              {ficha.partes.map((p, i) => (
                <li key={p.ancla}>
                  <button
                    type="button"
                    onClick={() => { setPartes(true); setParteActiva(i === parteActiva ? null : i) }}
                    className={`flex w-full gap-2 rounded-lg p-1.5 text-left ${i === parteActiva ? 'bg-quirofano-50 ring-1 ring-quirofano-200' : 'hover:bg-quirofano-50'}`}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-quirofano-600 text-[11px] font-semibold text-white">{i + 1}</span>
                    <span>
                      <span className="font-medium text-slate-800">{p.nombre}</span>
                      {i === parteActiva && <span className="mt-0.5 block text-slate-600">{p.descripcion}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          {tomaActual && (
            <div>
              <h2 className="font-semibold text-quirofano-900">{tomaActual.nombre}</h2>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {tomaActual.dedos.map((d) => (
                  <li key={d.dedo} className="flex items-center gap-1.5 rounded-full bg-slate-50 py-0.5 pr-2.5 pl-0.5 text-xs">
                    <span className="rounded-full px-1.5 py-0.5 font-bold text-white" style={{ background: COLOR_DEDO[d.dedo] }}>{LETRA_DEDO[d.dedo]}</span>
                    {NOMBRE_DEDO[d.dedo]}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <article className="space-y-5 rounded-2xl border border-quirofano-100 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-quirofano-900">{ficha.nombre}</h2>
            {ficha.otrosNombres.length > 0 && <p className="text-xs text-acero">También: {ficha.otrosNombres.join(', ')}</p>}
          </div>
          <EstadoRevision revision={ficha.revision} />
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded-full bg-quirofano-900 px-2.5 py-0.5 text-white">{NOMBRE_FUNCION[ficha.funcion]}</span>
          {ficha.especialidades.map((e) => (
            <span key={e} className="rounded-full bg-quirofano-50 px-2.5 py-0.5 text-quirofano-800 ring-1 ring-quirofano-100">{NOMBRE_ESPECIALIDAD[e]}</span>
          ))}
        </div>
        <p className="max-w-3xl text-slate-700">{ficha.resumen}</p>
        <p className="text-sm text-slate-600"><span className="text-acero">Medidas: </span>{ficha.medidas}</p>

        <Lista titulo="Para qué se usa" items={ficha.usos} />

        <div>
          <h3 className="text-sm font-semibold text-quirofano-800">Cómo se toma</h3>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {ficha.tomas.map((t) => (
              <section key={t.id} className="rounded-xl bg-papel p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-medium text-quirofano-900">{t.nombre}</h4>
                  <button
                    type="button"
                    onClick={() => setToma(t.id === toma ? null : t.id)}
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-xs text-quirofano-700 ring-1 ring-quirofano-200 hover:bg-white"
                  >
                    {t.id === toma ? 'Ocultar en 3D' : 'Ver en 3D'}
                  </button>
                </div>
                <p className="mt-1 text-slate-600">{t.cuando}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-700">
                  {t.pasos.map((p) => <li key={p}>{p}</li>)}
                </ol>
              </section>
            ))}
          </div>
        </div>

        <Lista titulo="Errores frecuentes" items={ficha.errores} />
        <Lista titulo="A tener en cuenta" items={ficha.notas} />
        <div>
          <h3 className="text-sm font-semibold text-quirofano-800">Fuentes</h3>
          <div className="mt-1"><ListaFuentes ids={ficha.fuentes} /></div>
        </div>
      </article>
    </section>
  )
}

function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h3 className="text-sm font-semibold text-quirofano-800">{titulo}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
        {items.map((i) => <li key={i}>{i}</li>)}
      </ul>
    </div>
  )
}
