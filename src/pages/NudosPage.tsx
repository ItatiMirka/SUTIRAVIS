import { lazy, Suspense } from 'react'
import { Link, useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import Pestanas from '../components/Pestanas'
import { hilos, tecnicas } from '../content'
import { NOMBRE_TIPO_TECNICA, type FichaTecnica } from '../content/schema'
import { PESTANAS_NUDOS } from '../data/secciones'
import type { NombreCamara } from '../three/ReproductorNudo'

// El motor 3D se descarga solo al abrir la página.
const ReproductorNudo = lazy(() => import('../three/ReproductorNudo'))

const CAMARAS: NombreCamara[] = ['cirujano', 'lateral', 'arriba']

/** Dirección del video MP4 de una técnica (se genera con scripts/grabar-videos.mjs). */
export function urlVideo(id: string) {
  return `${import.meta.env.BASE_URL}videos/${id}.mp4`
}

export function CabeceraNudos({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <header className="space-y-3">
      <p className="text-sm font-medium text-quirofano-600">Módulo 5 · Nudos y suturas</p>
      <h1 className="text-2xl font-semibold text-quirofano-900">{titulo}</h1>
      <div className="max-w-3xl text-slate-700">{children}</div>
      <Pestanas items={PESTANAS_NUDOS} />
    </header>
  )
}

function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <section className="space-y-2">
      <h3 className="font-semibold text-quirofano-900">{titulo}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  )
}

function FichaTexto({ ficha }: { ficha: FichaTecnica }) {
  const relacionados = hilos.filter((h) => ficha.hilos.includes(h.id))
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-quirofano-900">Errores frecuentes</h2>
        <div className="overflow-x-auto rounded-xl border border-quirofano-100 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-quirofano-50 text-quirofano-800">
              <tr>
                <th className="px-3 py-2 font-medium">Error</th>
                <th className="px-3 py-2 font-medium">Qué provoca</th>
                <th className="px-3 py-2 font-medium">Cómo evitarlo</th>
              </tr>
            </thead>
            <tbody>
              {ficha.errores.map((e) => (
                <tr key={e.error} className="border-t border-quirofano-50 align-top">
                  <td className="px-3 py-2 font-medium text-slate-800">{e.error}</td>
                  <td className="px-3 py-2 text-slate-700">{e.consecuencia}</td>
                  <td className="px-3 py-2 text-slate-700">{e.prevencion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-3">
        <Lista titulo="Cuándo se usa" items={ficha.indicaciones} />
        <Lista titulo="Ventajas" items={ficha.ventajas} />
        <Lista titulo="Desventajas" items={ficha.desventajas} />
      </div>

      <section className="space-y-2 text-sm text-slate-700">
        <h3 className="font-semibold text-quirofano-900">Material de la animación</h3>
        <p>{ficha.material}</p>
        {relacionados.length > 0 && (
          <p>
            Hilos relacionados:{' '}
            {relacionados.map((h, i) => (
              <span key={h.id}>
                {i > 0 && ', '}
                <Link to={`/hilos?hilo=${h.id}`} className="text-quirofano-600 underline">
                  {h.nombre}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold text-quirofano-900">Fuentes</h3>
        <ListaFuentes ids={ficha.fuentes} />
      </section>

      <p className="rounded-xl bg-papel px-4 py-3 text-xs text-slate-600">
        La animación es un esquema: las medidas (distancia al borde, profundidad, separación) siguen las fuentes, pero el
        tejido no se deforma como la piel real ni se ven las manos. Sirve para entender la secuencia, no reemplaza la
        práctica supervisada.
      </p>
    </div>
  )
}

export default function NudosPage() {
  const [q] = useSearchParams()
  const ficha = tecnicas.find((t) => t.id === q.get('tecnica')) ?? tecnicas[0]
  const tInicial = Number(q.get('t')) || 0
  const camaraQ = q.get('camara') as NombreCamara | null
  const camaraInicial = camaraQ && CAMARAS.includes(camaraQ) ? camaraQ : 'cirujano'
  const grupos = (['nudo', 'sutura'] as const).map((tipo) => ({ tipo, items: tecnicas.filter((t) => t.tipo === tipo) }))

  return (
    <div className="space-y-6">
      <CabeceraNudos titulo="Nudos y suturas en 3D">
        <p>
          Cada técnica animada paso a paso. Puedes pausar, ir cuadro a cuadro, cambiar la velocidad y girar la cámara
          libremente. Las marcas muestran el ángulo de entrada, la distancia al borde y el sentido de cada lazada.
        </p>
      </CabeceraNudos>

      <nav aria-label="Técnicas" className="space-y-3">
        {grupos.map((g) => (
          <div key={g.tipo} className="flex flex-wrap items-center gap-2">
            <span className="w-32 text-sm font-medium text-quirofano-800">{NOMBRE_TIPO_TECNICA[g.tipo]}</span>
            {g.items.map((t) => (
              <Link
                key={t.id}
                to={`?tecnica=${t.id}`}
                aria-current={t.id === ficha.id ? 'page' : undefined}
                className={`rounded-full px-3 py-1 text-sm ${
                  t.id === ficha.id
                    ? 'bg-quirofano-600 text-white'
                    : 'bg-white text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50'
                }`}
              >
                {t.nombre}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-quirofano-900">{ficha.nombre}</h2>
          <EstadoRevision revision={ficha.revision} />
          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-600 ring-1 ring-quirofano-100">
            Nivel {ficha.nivel === 'basico' ? 'básico' : 'avanzado'}
          </span>
        </div>
        {ficha.otrosNombres.length > 0 && <p className="text-sm text-acero">También: {ficha.otrosNombres.join(', ')}</p>}
        <p className="max-w-3xl text-slate-700">{ficha.resumen}</p>
      </section>

      <Suspense
        fallback={<div className="flex h-[52vh] items-center justify-center rounded-2xl bg-[#eef3f1] text-sm text-acero">Cargando 3D…</div>}
      >
        <ReproductorNudo
          key={`${ficha.id}-${tInicial}-${camaraInicial}`}
          ficha={ficha}
          tInicial={tInicial}
          camaraInicial={camaraInicial}
          video={urlVideo(ficha.id)}
        />
      </Suspense>

      <FichaTexto ficha={ficha} />
    </div>
  )
}
