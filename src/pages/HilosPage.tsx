import { lazy, Suspense } from 'react'
import { Link, useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import LineaTiempoHilos from '../components/LineaTiempoHilos'
import ListaFuentes from '../components/ListaFuentes'
import Pestanas from '../components/Pestanas'
import { hilos } from '../content'
import { PROPIEDADES } from '../content/formato'
import { NOMBRE_ESTRUCTURA, type FichaHilo } from '../content/schema'
import { PESTANAS_HILOS, TEXTO_ESTRUCTURA } from '../data/secciones'

const Viewer3D = lazy(() => import('../three/Viewer3D'))
const HiloMesh = lazy(() => import('../three/HiloMesh'))

export function CabeceraHilos({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <header className="space-y-3">
      <p className="text-sm font-medium text-quirofano-600">Módulo 2 · Hilos</p>
      <h1 className="text-2xl font-semibold text-quirofano-900">{titulo}</h1>
      <div className="max-w-3xl text-slate-700">{children}</div>
      <Pestanas items={PESTANAS_HILOS} />
    </header>
  )
}

export function VisorHilos({ lista, alto = 'h-[34vh] min-h-[220px]' }: { lista: FichaHilo[]; alto?: string }) {
  return (
    <div className={`${alto} overflow-hidden rounded-2xl border border-quirofano-100 bg-[#eef3f1]`}>
      <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</div>}>
        <Viewer3D cuadricula={false} margen={0.8} etiqueta={`Hilo ampliado: ${lista.map((h) => `${h.nombre}, ${NOMBRE_ESTRUCTURA[h.estructura].toLowerCase()}`).join('; ')}`}>
          <HiloMesh hilos={lista} />
        </Viewer3D>
      </Suspense>
    </div>
  )
}

export default function HilosPage() {
  const [q, setQ] = useSearchParams()
  const hilo = hilos.find((h) => h.id === q.get('hilo')) ?? hilos.find((h) => h.id === 'poliglactina-910')!

  return (
    <div className="space-y-6">
      <CabeceraHilos titulo="Tipos de hilos">
        <p>
          Un hilo se describe por su material, si se absorbe o no, su estructura (un solo filamento o muchos trenzados)
          y cuánto tiempo sostiene el tejido. Elige un hilo para ver su ficha y su estructura ampliada en 3D.
        </p>
      </CabeceraHilos>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Hilos" className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          {[true, false].map((abs) => (
            <section key={String(abs)}>
              <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-acero uppercase">
                {abs ? 'Absorbibles' : 'No absorbibles'}
              </h2>
              <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0.5">
                {hilos.filter((h) => h.absorbible === abs).map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      aria-current={h.id === hilo.id ? 'true' : undefined}
                      onClick={() => setQ({ hilo: h.id })}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                        h.id === hilo.id
                          ? 'bg-quirofano-900 text-white'
                          : 'bg-white text-slate-700 ring-1 ring-quirofano-100 hover:bg-quirofano-50 lg:ring-0'
                      }`}
                    >
                      <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/60" style={{ background: h.color.hex }} />
                      {h.nombre}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <section className="min-w-0 space-y-5">
          <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
            <VisorHilos lista={[hilo]} />
            <aside className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5 text-sm">
              <h2 className="font-semibold text-quirofano-900">{NOMBRE_ESTRUCTURA[hilo.estructura]}</h2>
              <p className="text-slate-700">{TEXTO_ESTRUCTURA[hilo.estructura]}</p>
              <p className="text-xs text-acero">
                Muy ampliado: un hilo 3-0 mide unos 0,2 mm de diámetro. Gira el modelo con un dedo y acércalo con dos.
              </p>
              <Link to={`/hilos/comparar?h=${hilo.id},${hilo.estructura === 'monofilamento' ? 'poliglactina-910' : 'poliglecaprona-25'}`} className="inline-block text-quirofano-600 underline">
                Compararlo con un hilo {hilo.estructura === 'monofilamento' ? 'trenzado' : 'monofilamento'}
              </Link>
            </aside>
          </div>

          <article className="space-y-5 rounded-2xl border border-quirofano-100 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-quirofano-900">{hilo.nombre}</h2>
                {hilo.marcas.length > 0 && <p className="text-xs text-acero">Ejemplos de marca: {hilo.marcas.join(', ')}</p>}
              </div>
              <EstadoRevision revision={hilo.revision} />
            </div>
            <p className="max-w-3xl text-slate-700">{hilo.resumen}</p>

            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[200px_1fr]">
              {PROPIEDADES.map((p) => (
                <div key={p.etiqueta} className="contents">
                  <dt className="text-acero">{p.etiqueta}</dt>
                  <dd className="text-slate-800">{p.valor(hilo)}</dd>
                </div>
              ))}
            </dl>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-quirofano-800">Cuánto sostiene y cuánto dura</h3>
              <LineaTiempoHilos hilos={[hilo]} />
            </div>

            <Lista titulo="Para qué se usa" items={hilo.usos} />
            <Lista titulo="A tener en cuenta" items={hilo.notas} />
            <div>
              <h3 className="text-sm font-semibold text-quirofano-800">Fuentes</h3>
              <div className="mt-1"><ListaFuentes ids={hilo.fuentes} /></div>
            </div>
          </article>
        </section>
      </div>
    </div>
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
