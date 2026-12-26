import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import ListaFuentes from '../components/ListaFuentes'
import PestanasAgujas from '../components/PestanasAgujas'
import { envases, urlCommons } from '../content'
import { enlaceAguja } from '../content/enlaces'
import { NOMBRE_FORMA, NOMBRE_PUNTA, type Envase } from '../content/schema'

const PASOS = [
  ['Hilo', 'Nombre comercial, material (por ejemplo, poliglactina 910 o polipropileno) y si es absorbible.'],
  ['Calibre', 'En USP (3-0, 4-0…: más ceros, más fino) y en métrico (décimas de milímetro).'],
  ['Largo del hilo', 'En centímetros.'],
  ['Aguja', 'Código del fabricante, largo sobre la curva en mm, curvatura (3/8c = 3/8 de círculo) y tipo de punta, en texto y con un símbolo.'],
  ['Producto', 'Referencia (REF), lote (LOT), fechas de fabricación y de caducidad.'],
  ['Símbolos', 'Estéril y cómo se esterilizó, un solo uso, conservación, marcado CE. Son símbolos de la norma ISO 15223-1.'],
] as const

export default function EnvasesPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-medium text-quirofano-600">Módulo 1 · Agujas y envases</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">Leer el envase</h1>
        <p className="max-w-3xl text-slate-700">
          Antes de abrir un envase se puede saber qué hilo y qué aguja trae. Toca los números sobre cada foto
          para ver qué significa cada dato, y abre la aguja en 3D.
        </p>
        <PestanasAgujas />
      </header>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-quirofano-900 p-5 text-white">
        <div className="max-w-xl">
          <h2 className="font-semibold">¿Tienes un envase a mano?</h2>
          <p className="mt-1 text-sm text-quirofano-100">Sube una foto: la web reconoce el hilo y te ayuda a leer cada dato.</p>
        </div>
        <Link to="/agujas/envases/foto" className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-quirofano-900 hover:bg-quirofano-100">
          Subir la foto de un envase
        </Link>
      </section>

      <section aria-labelledby="que-buscar" className="rounded-2xl border border-quirofano-100 bg-white p-5">
        <h2 id="que-buscar" className="font-semibold text-quirofano-900">Qué buscar en cualquier envase</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {PASOS.map(([t, d]) => (
            <div key={t}>
              <dt className="font-medium text-quirofano-800">{t}</dt>
              <dd className="text-slate-700">{d}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-acero">
          Cada fabricante ordena los datos a su manera y usa sus propios códigos de aguja.
        </p>
        <div className="mt-2"><ListaFuentes ids={['iso-15223-1']} /></div>
      </section>

      {envases.map((e) => <TarjetaEnvase key={e.id} envase={e} />)}

      <p className="text-xs text-acero">
        Las marcas comerciales que se ven en las fotos pertenecen a sus dueños. Se muestran solo con fines
        educativos y no implican relación ni respaldo. Las fotos vienen de Wikimedia Commons, con licencias libres;
        cada una indica su autoría y licencia.
      </p>
    </div>
  )
}

const ZOOM = 3

/**
 * Posición de fondo (en %) que centra la lupa en el punto p (en % de la foto).
 * Con background-position en %, el punto p% de la imagen queda en el p% del
 * recuadro; se corrige para que quede en el centro.
 * `proporcion`: en el eje vertical, (alto / ancho de la foto) dividido por (alto / ancho del recuadro).
 */
function posicionLupa(p: number, proporcion = 1): number {
  const visible = 1 / (ZOOM * proporcion) // fracción de la imagen que entra en el recuadro
  if (visible >= 1) return 50
  const inicio = p / 100 - visible / 2
  return Math.min(100, Math.max(0, (inicio / (1 - visible)) * 100))
}

function TarjetaEnvase({ envase: e }: { envase: Envase }) {
  const [activa, setActiva] = useState<number | null>(null)
  const [verNumeros, setVerNumeros] = useState(true)
  const img = e.imagen
  const marca = activa === null ? null : e.marcas[activa]

  return (
    <article id={e.id} className="scroll-mt-28 space-y-4 rounded-2xl border border-quirofano-100 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-quirofano-900">{e.titulo}</h2>
        {e.revision.estado === 'borrador' && (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800">
            Borrador: pendiente de revisión clínica
          </span>
        )}
      </div>
      <p className="max-w-3xl text-sm text-slate-700">{e.resumen}</p>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <figure className="space-y-2">
          <div
            className="relative isolate overflow-hidden rounded-xl bg-slate-100"
            style={{ aspectRatio: `${img.ancho} / ${img.alto}` }}
          >
            <img
              src={urlCommons(img.archivo, 1280)}
              srcSet={`${urlCommons(img.archivo, 640)} 640w, ${urlCommons(img.archivo, 1280)} 1280w`}
              sizes="(min-width: 1024px) 60vw, 100vw"
              alt={`Foto del envase: ${e.titulo}`}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
            {verNumeros &&
              e.marcas.map((m, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Dato ${i + 1}: ${m.campo}`}
                  aria-pressed={activa === i}
                  onClick={() => setActiva(activa === i ? null : i)}
                  className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-semibold shadow transition-all ${
                    activa === i
                      ? 'z-10 h-7 w-7 bg-amber-400 text-xs text-slate-900 ring-2 ring-white'
                      : 'h-4 w-4 bg-quirofano-900/75 text-[9px] text-white ring-1 ring-white/80 hover:scale-125 sm:h-5 sm:w-5 sm:text-[10px]'
                  }`}
                  style={{ left: `${m.x}%`, top: `${m.y}%` }}
                >
                  {i + 1}
                </button>
              ))}
          </div>
          <figcaption className="text-xs text-acero">
            Foto: {img.autoria},{' '}
            {img.licenciaUrl ? (
              <a href={img.licenciaUrl} target="_blank" rel="noreferrer" className="underline">{img.licencia}</a>
            ) : (
              img.licencia
            )}
            , vía{' '}
            <a href={img.paginaUrl} target="_blank" rel="noreferrer" className="underline">Wikimedia Commons</a>
            . Los números se agregaron encima; la foto no se modificó.{' '}
            <button type="button" className="text-quirofano-600 underline" onClick={() => setVerNumeros(!verNumeros)}>
              {verNumeros ? 'Ocultar los números' : 'Mostrar los números'}
            </button>
          </figcaption>
        </figure>

        <div className="space-y-4">
          {marca ? (
            <div className="space-y-1">
              <div
                role="img"
                aria-label={`Ampliación: ${marca.texto}`}
                className="aspect-[2/1] w-full rounded-xl bg-slate-100 bg-no-repeat ring-1 ring-quirofano-100"
                style={{
                  backgroundImage: `url("${urlCommons(img.archivo, 1280)}")`,
                  backgroundSize: `${ZOOM * 100}% auto`,
                  backgroundPosition: `${posicionLupa(marca.x)}% ${posicionLupa(marca.y, (2 * img.alto) / img.ancho)}%`,
                }}
              />
              <p className="text-xs text-acero">Ampliación del dato {activa! + 1}.</p>
            </div>
          ) : (
            <p className="rounded-xl bg-quirofano-50 px-3 py-2 text-xs text-quirofano-800">
              Toca un número en la foto o en la lista para ampliar esa parte del envase.
            </p>
          )}
          <ol className="max-h-[28rem] space-y-1 overflow-y-auto pr-1 text-sm">
            {e.marcas.map((m, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setActiva(activa === i ? null : i)}
                  className={`flex w-full gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                    activa === i ? 'bg-amber-50 ring-1 ring-amber-300' : 'hover:bg-quirofano-50'
                  }`}
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-quirofano-900 text-[11px] font-semibold text-white">
                    {i + 1}
                  </span>
                  <span>
                    <span className="font-medium text-quirofano-900">{m.campo}</span>{' '}
                    <span className="rounded bg-slate-100 px-1 font-mono text-xs text-slate-700">{m.texto}</span>
                    {activa === i && <span className="mt-1 block text-slate-700">{m.explicacion}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          {e.aguja && (
            <Link
              to={enlaceAguja(e.aguja, { envase: e.id })}
              className="inline-block rounded-full bg-quirofano-900 px-4 py-2 text-sm font-medium text-white hover:bg-quirofano-800"
            >
              Ver esta aguja en 3D: {NOMBRE_FORMA[e.aguja.forma]}, {e.aguja.largoMm} mm,{' '}
              {NOMBRE_PUNTA[e.aguja.punta].toLowerCase()}
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
