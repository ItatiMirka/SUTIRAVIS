import { Link, useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import LineaTiempoHilos from '../components/LineaTiempoHilos'
import ListaFuentes from '../components/ListaFuentes'
import { hilos } from '../content'
import { PROPIEDADES } from '../content/formato'
import { CabeceraHilos, VisorHilos } from './HilosPage'

const MAX = 3
const PREDETERMINADOS = ['poliglactina-910', 'poliglecaprona-25', 'nylon']

export default function ComparadorHilosPage() {
  const [q, setQ] = useSearchParams()
  const pedidos = (q.get('h') ?? PREDETERMINADOS.join(',')).split(',')
  const elegidos = pedidos
    .map((id) => hilos.find((h) => h.id === id))
    .filter((h, i, todos): h is NonNullable<typeof h> => h !== undefined && todos.indexOf(h) === i)
    .slice(0, MAX)
  const ids = elegidos.map((h) => h.id)
  const guardar = (nuevos: string[]) => setQ({ h: nuevos.join(',') })
  const fuentes = [...new Set(elegidos.flatMap((h) => h.fuentes))]

  return (
    <div className="space-y-6">
      <CabeceraHilos titulo="Comparar hilos">
        <p>Elige 2 o 3 hilos para ver sus propiedades lado a lado, cuánto sostienen el tejido y su estructura en 3D.</p>
      </CabeceraHilos>

      <fieldset className="rounded-2xl border border-quirofano-100 bg-white p-4">
        <legend className="px-1 text-sm font-medium text-quirofano-900">
          Hilos elegidos ({elegidos.length} de {MAX})
        </legend>
        <ul className="flex flex-wrap gap-1.5">
          {hilos.map((h) => {
            const activo = ids.includes(h.id)
            const lleno = !activo && ids.length >= MAX
            return (
              <li key={h.id}>
                <button
                  type="button"
                  aria-pressed={activo}
                  disabled={lleno}
                  onClick={() => guardar(activo ? ids.filter((x) => x !== h.id) : [...ids, h.id])}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${
                    activo
                      ? 'bg-quirofano-900 text-white'
                      : 'bg-quirofano-50 text-slate-700 hover:bg-quirofano-100 disabled:opacity-40'
                  }`}
                >
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: h.color.hex }} />
                  {h.nombre}
                </button>
              </li>
            )
          })}
        </ul>
        {ids.length >= MAX && <p className="mt-2 text-xs text-acero">Quita uno para elegir otro.</p>}
      </fieldset>

      {elegidos.length < 2 ? (
        <p className="rounded-2xl border border-dashed border-quirofano-200 bg-white p-5 text-sm text-slate-600">
          Elige al menos dos hilos para compararlos.
        </p>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="font-semibold text-quirofano-900">Estructura ampliada</h2>
            <VisorHilos lista={elegidos} alto="h-[38vh] min-h-[240px]" />
            <ol className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
              {elegidos.map((h, i) => (
                <li key={h.id} className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: h.color.hex }} />
                  {i === 0 ? 'Arriba' : i === elegidos.length - 1 ? 'Abajo' : 'Al medio'}: {h.nombre}
                </li>
              ))}
            </ol>
          </section>

          <section className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5">
            <h2 className="font-semibold text-quirofano-900">Cuánto sostienen y cuánto duran</h2>
            <LineaTiempoHilos hilos={elegidos} />
          </section>

          <section className="overflow-x-auto rounded-2xl border border-quirofano-100 bg-white">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">Propiedades de los hilos elegidos</caption>
              <thead>
                <tr className="border-b border-quirofano-100 bg-quirofano-50">
                  <th scope="col" className="w-44 p-3 font-medium text-acero">Propiedad</th>
                  {elegidos.map((h) => (
                    <th key={h.id} scope="col" className="p-3 font-semibold text-quirofano-900">
                      <Link to={`/hilos?hilo=${h.id}`} className="underline decoration-quirofano-200">{h.nombre}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PROPIEDADES.map((p) => {
                  const valores = elegidos.map((h) => p.valor(h))
                  const distinto = new Set(valores).size > 1
                  return (
                    <tr key={p.etiqueta} className="border-b border-quirofano-50 align-top">
                      <th scope="row" className="p-3 font-normal text-acero">{p.etiqueta}</th>
                      {valores.map((v, i) => (
                        <td key={elegidos[i].id} className={`p-3 ${distinto ? 'text-slate-900' : 'text-slate-500'}`}>{v}</td>
                      ))}
                    </tr>
                  )
                })}
                <tr className="border-b border-quirofano-50 align-top">
                  <th scope="row" className="p-3 font-normal text-acero">Para qué se usa</th>
                  {elegidos.map((h) => (
                    <td key={h.id} className="p-3 text-slate-800">
                      <ul className="list-disc space-y-1 pl-4">{h.usos.map((u) => <li key={u}>{u}</li>)}</ul>
                    </td>
                  ))}
                </tr>
                <tr className="align-top">
                  <th scope="row" className="p-3 font-normal text-acero">Revisión</th>
                  {elegidos.map((h) => (
                    <td key={h.id} className="p-3"><EstadoRevision revision={h.revision} /></td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="px-3 pb-3 text-xs text-acero">Los valores que cambian entre hilos se ven más oscuros.</p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-quirofano-800">Fuentes</h2>
            <div className="mt-1"><ListaFuentes ids={fuentes} /></div>
          </section>
        </>
      )}
    </div>
  )
}
