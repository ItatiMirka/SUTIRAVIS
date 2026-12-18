import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import PestanasAgujas from '../components/PestanasAgujas'
import SimboloPunta from '../components/SimboloPunta'
import { agujas, envases } from '../content'
import { agujaDeEnlace } from '../content/enlaces'
import {
  CATEGORIAS,
  CUERPOS,
  FORMAS,
  NOMBRE_CATEGORIA,
  NOMBRE_CUERPO,
  NOMBRE_FORMA,
  NOMBRE_PUNTA,
  NOMBRE_UNION,
  PUNTAS,
  UNIONES,
  type FichaAguja,
  type ParametrosAguja,
} from '../content/schema'
import { medidasAguja } from '../three/arco'

// El motor 3D se descarga solo al entrar aquí.
const Viewer3D = lazy(() => import('../three/Viewer3D'))
const NeedleMesh = lazy(() => import('../three/NeedleMesh'))

const mm = (n: number) => `${n.toLocaleString('es', { maximumFractionDigits: 1 })} mm`

const descripcion = (p: ParametrosAguja) =>
  `${NOMBRE_FORMA[p.forma]}, punta ${NOMBRE_PUNTA[p.punta].toLowerCase()}, ${p.largoMm} mm`

export default function NeedlesPage() {
  const [q, setQ] = useSearchParams()
  const leida = agujaDeEnlace(q)
  const envase = leida ? envases.find((e) => e.id === q.get('envase')) : undefined
  const ficha = leida ? null : (agujas.find((a) => a.id === q.get('ficha')) ?? agujas.find((a) => a.id === 'forma-3-8')!)
  const original = leida ?? ficha!.parametros
  // La clave reinicia el generador cada vez que se elige otra aguja.
  const clave = q.toString()

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-medium text-quirofano-600">Módulo 1 · Agujas y envases</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">Tipos de agujas</h1>
        <p className="max-w-3xl text-slate-700">
          Una aguja se describe por cuatro rasgos: su forma, su punta, su cuerpo y cómo se une al hilo.
          Elige un tipo para verlo en 3D. Cada aguja la construye el código a partir de sus medidas.
        </p>
        <PestanasAgujas />
      </header>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Catalogo actual={ficha?.id ?? null} elegir={(id) => setQ({ ficha: id })} />
        <Detalle
          key={clave}
          ficha={ficha}
          original={original}
          envase={envase?.titulo}
          envaseId={envase?.id}
          evaluador={leida && q.get('origen') === 'evaluador' ? (agujas.find((a) => a.id === q.get('ficha')) ?? null) : undefined}
        />
      </div>
    </div>
  )
}

function Catalogo({ actual, elegir }: { actual: string | null; elegir: (id: string) => void }) {
  return (
    <nav aria-label="Tipos de agujas" className="space-y-4 lg:sticky lg:top-28 lg:self-start">
      {CATEGORIAS.map((c) => (
        <section key={c}>
          <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-acero uppercase">{NOMBRE_CATEGORIA[c]}</h2>
          <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
            {agujas
              .filter((a) => a.categoria === c)
              .map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    aria-current={a.id === actual ? 'true' : undefined}
                    onClick={() => elegir(a.id)}
                    className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                      a.id === actual
                        ? 'bg-quirofano-900 text-white'
                        : 'bg-white text-slate-700 ring-1 ring-quirofano-100 hover:bg-quirofano-50 lg:ring-0'
                    }`}
                  >
                    {a.nombre.replace(/^Aguja (de )?/, '').replace(/^./, (l) => l.toUpperCase())}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}

interface DetalleProps {
  ficha: FichaAguja | null
  original: ParametrosAguja
  envase?: string
  envaseId?: string
  /** Si la aguja viene del evaluador: la ficha que la explica (o null). */
  evaluador?: FichaAguja | null
}

function Detalle({ ficha, original, envase, envaseId, evaluador }: DetalleProps) {
  const navegar = useNavigate()
  const [p, setP] = useState<ParametrosAguja>(original)
  const modificada = JSON.stringify(p) !== JSON.stringify(original)
  const m = medidasAguja(p.forma, p.largoMm)

  return (
    <section className="min-w-0 space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <div className="relative h-[50vh] min-h-[300px] overflow-hidden rounded-2xl border border-quirofano-100 bg-[#eef3f1]">
          <div className="pointer-events-none absolute top-3 left-3 z-10">
            <SimboloPunta punta={p.punta} />
          </div>
          <Suspense
            fallback={<div className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</div>}
          >
            <Viewer3D etiqueta={`Aguja: ${descripcion(p)}`}>
              <NeedleMesh parametros={p} />
            </Viewer3D>
          </Suspense>
        </div>

        <aside className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-5">
          <div>
            <h2 className="font-semibold text-quirofano-900">
              {modificada ? 'Aguja modificada' : (ficha?.nombre ?? (evaluador !== undefined ? 'Aguja sugerida' : 'Aguja leída en el envase'))}
            </h2>
            <p className="mt-1 text-xs text-acero">{descripcion(p)}</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-acero">Largo sobre la curva</dt>
            <dd className="text-right font-medium">{mm(m.largoMm)}</dd>
            <dt className="text-acero">Cuerda</dt>
            <dd className="text-right font-medium">{mm(m.cuerdaMm)}</dd>
            {m.radioMm !== null && (
              <>
                <dt className="text-acero">Radio de curvatura</dt>
                <dd className="text-right font-medium">{mm(m.radioMm)}</dd>
              </>
            )}
            <dt className="text-acero">Altura de la curva</dt>
            <dd className="text-right font-medium">{mm(m.flechaMm)}</dd>
          </dl>
          <p className="text-xs text-acero">Cuadrícula: cada cuadro mide 1 mm; las líneas fuertes, 10 mm.</p>

          <details className="rounded-xl bg-quirofano-50 p-3 text-sm" open={!ficha}>
            <summary className="cursor-pointer font-medium text-quirofano-800">Cambiar la aguja</summary>
            <Generador p={p} setP={setP} />
            {modificada && (
              <button type="button" className="mt-3 text-quirofano-600 underline" onClick={() => setP(original)}>
                Volver a la aguja original
              </button>
            )}
          </details>
        </aside>
      </div>

      {ficha ? (
        <article className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-quirofano-900">{ficha.nombre}</h2>
            <EstadoRevision revision={ficha.revision} />
          </div>
          <p className="max-w-3xl text-slate-700">{ficha.resumen}</p>
          {ficha.usos.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-quirofano-800">Para qué se usa</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {ficha.usos.map((u) => <li key={u}>{u}</li>)}
              </ul>
            </div>
          )}
          {ficha.notas.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-quirofano-800">A tener en cuenta</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {ficha.notas.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </div>
          )}
          <div>
            <h3 className="text-sm font-semibold text-quirofano-800">Fuentes</h3>
            <div className="mt-1"><ListaFuentes ids={ficha.fuentes} /></div>
          </div>
        </article>
      ) : evaluador !== undefined ? (
        <article className="space-y-2 rounded-2xl border border-quirofano-100 bg-white p-5 text-sm text-slate-700">
          <h2 className="text-lg font-semibold text-quirofano-900">Aguja sugerida por el evaluador</h2>
          <p>
            La forma y la punta son las de la opción elegida. El largo y el diámetro son un ejemplo: en la práctica
            dependen del calibre del hilo y del tejido.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {evaluador && (
              <Link to={`/agujas?ficha=${evaluador.id}`} className="text-quirofano-600 underline">
                Ver la ficha: {evaluador.nombre}
              </Link>
            )}
            <button type="button" onClick={() => navegar(-1)} className="text-quirofano-600 underline">
              Volver al evaluador
            </button>
          </div>
        </article>
      ) : (
        <article className="space-y-2 rounded-2xl border border-quirofano-100 bg-white p-5 text-sm text-slate-700">
          <h2 className="text-lg font-semibold text-quirofano-900">Aguja leída en el envase</h2>
          {envase && <p>Envase: {envase}.</p>}
          <p>
            La forma, el largo y la punta salen del envase. El diámetro del alambre no figura en él: el modelo usa un
            valor aproximado.
          </p>
          <Link to={envaseId ? `/agujas/envases#${envaseId}` : '/agujas/envases'} className="text-quirofano-600 underline">
            Volver al envase
          </Link>
        </article>
      )}
    </section>
  )
}

function Generador({ p, setP }: { p: ParametrosAguja; setP: (p: ParametrosAguja) => void }) {
  const selector = <K extends 'forma' | 'punta' | 'cuerpo' | 'union'>(
    campo: K,
    etiqueta: string,
    opciones: readonly ParametrosAguja[K][],
    nombres: Record<ParametrosAguja[K], string>,
  ) => (
    <label className="block">
      <span className="text-slate-700">{etiqueta}</span>
      <select
        className="mt-1 w-full rounded-lg border border-quirofano-200 bg-white px-3 py-2"
        value={p[campo]}
        onChange={(e) => setP({ ...p, [campo]: e.target.value })}
      >
        {opciones.map((o) => <option key={o} value={o}>{nombres[o]}</option>)}
      </select>
    </label>
  )

  return (
    <div className="mt-3 space-y-3">
      {selector('forma', 'Forma', FORMAS, NOMBRE_FORMA)}
      {selector('punta', 'Punta', PUNTAS, NOMBRE_PUNTA)}
      {selector('cuerpo', 'Cuerpo', CUERPOS, NOMBRE_CUERPO)}
      {selector('union', 'Unión con el hilo', UNIONES, NOMBRE_UNION)}
      <label className="block">
        <span className="flex justify-between text-slate-700">Largo <output>{mm(p.largoMm)}</output></span>
        <input
          type="range" min={5} max={60} step={0.5} value={p.largoMm}
          className="mt-1 w-full accent-quirofano-600"
          onChange={(e) => setP({ ...p, largoMm: Number(e.target.value) })}
        />
      </label>
      <label className="block">
        <span className="flex justify-between text-slate-700">
          Diámetro del alambre <output>{p.diametroMm.toFixed(2)} mm</output>
        </span>
        <input
          type="range" min={0.1} max={1.4} step={0.05} value={p.diametroMm}
          className="mt-1 w-full accent-quirofano-600"
          onChange={(e) => setP({ ...p, diametroMm: Number(e.target.value) })}
        />
      </label>
    </div>
  )
}
