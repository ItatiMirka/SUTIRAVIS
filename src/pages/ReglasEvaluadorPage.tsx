import { Link } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import Pestanas from '../components/Pestanas'
import { casosEvaluador, evaluador, hilos } from '../content'
import { NOMBRE_CAPA, NOMBRE_ESTRUCTURA, type CasoPrueba, type FiltroHilo } from '../content/schema'
import { evaluar } from '../evaluador/motor'
import { PESTANAS_EVALUADOR } from '../data/secciones'

const nombreHilo = (id: string) => hilos.find((h) => h.id === id)?.nombre ?? id
const nombreRegion = (id: string) => evaluador.regiones.find((r) => r.id === id)?.nombre ?? id
const EFECTO = { descartar: 'Descarta', advertir: 'Deja con advertencia', aviso: 'Agrega un aviso' }

function describirFiltro(f: FiltroHilo): string {
  const partes: string[] = []
  if (f.absorbible !== undefined) partes.push(f.absorbible ? 'absorbibles' : 'no absorbibles')
  if (f.estructura) partes.push(f.estructura.map((e) => NOMBRE_ESTRUCTURA[e].toLowerCase()).join(' o '))
  if (f.mitadFuerzaHastaDias !== undefined) partes.push(`que pierden la mitad de la fuerza en ${f.mitadFuerzaHastaDias} días o menos`)
  if (f.ids) partes.push(f.ids.map(nombreHilo).join(', '))
  return `Hilos ${partes.join(', ')}`
}

function pasa(c: CasoPrueba): boolean {
  const r = evaluar(evaluador, hilos, c.entrada)
  if (!r) return false
  const ids = r.opciones.map((o) => o.hilo.id)
  const adv = r.opciones.filter((o) => o.advertencias.length).map((o) => o.hilo.id).sort()
  return (
    c.esperado.incluye.every((x) => ids.includes(x)) &&
    c.esperado.excluye.every((x) => !ids.includes(x)) &&
    JSON.stringify(adv) === JSON.stringify([...(c.esperado.advertidos ?? [])].sort()) &&
    JSON.stringify([...r.reglas].sort()) === JSON.stringify([...c.esperado.reglas].sort())
  )
}

export default function ReglasEvaluadorPage() {
  const resultados = casosEvaluador.map((c) => ({ c, ok: pasa(c) }))
  const correctos = resultados.filter((x) => x.ok).length

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-medium text-quirofano-600">Módulo 3 · Evaluador de sutura</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">Reglas y casos de prueba</h1>
        <p className="max-w-3xl text-slate-700">
          El evaluador parte de {evaluador.escenarios.length} escenarios (zona y plano) y les aplica {evaluador.reglas.length} reglas según
          el estado y la tensión de la herida. Una contraindicación descarta el hilo; no se suman ni restan puntos. Cada
          regla y cada caso queda en borrador hasta la revisión clínica.
        </p>
        <Pestanas items={PESTANAS_EVALUADOR} />
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-quirofano-900">Reglas</h2>
        <ol className="space-y-3">
          {evaluador.reglas.map((r) => (
            <li key={r.id} className="space-y-2 rounded-2xl border border-quirofano-100 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold text-quirofano-900">{r.titulo}</h3>
                <EstadoRevision revision={r.revision} />
              </div>
              <p className="text-xs text-acero">
                Cuándo: {[r.si.estado && `herida ${r.si.estado.join(' o ')}`, r.si.tension && `tensión ${r.si.tension.join(' o ')}`, r.si.capa && `plano: ${r.si.capa.map((c) => NOMBRE_CAPA[c].toLowerCase()).join(', ')}`].filter(Boolean).join(' · ')}
                {' · '}{EFECTO[r.efecto]}{r.filtro && `: ${describirFiltro(r.filtro).toLowerCase()}`}
              </p>
              <p className="text-slate-700">{r.texto}</p>
              <ListaFuentes ids={r.fuentes} />
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-quirofano-900">
          Casos de prueba: {correctos} de {resultados.length} correctos
        </h2>
        <p className="max-w-3xl text-sm text-slate-700">
          Cada caso dice qué debe responder el evaluador. Las pruebas automáticas los revisan en cada cambio. Si un
          resultado esperado no es el que enseñarías, ese caso es el que hay que corregir.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-quirofano-100 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-quirofano-100 bg-quirofano-50 text-xs text-acero">
                <th className="p-2.5 font-medium">Caso</th>
                <th className="p-2.5 font-medium">Debe ofrecer</th>
                <th className="p-2.5 font-medium">No debe ofrecer</th>
                <th className="p-2.5 font-medium">Con advertencia</th>
                <th className="p-2.5 font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map(({ c, ok }) => (
                <tr key={c.id} className="border-b border-quirofano-50 align-top">
                  <td className="p-2.5">
                    <Link
                      className="text-quirofano-700 underline decoration-quirofano-200"
                      to={`/evaluador?${new URLSearchParams(c.entrada).toString()}`}
                    >
                      {nombreRegion(c.entrada.region)}, {NOMBRE_CAPA[c.entrada.capa].toLowerCase()}
                    </Link>
                    <div className="text-xs text-acero">
                      {c.entrada.estado === 'limpia' ? 'Limpia' : 'Contaminada'} · {c.entrada.tension === 'alta' ? 'con tensión' : 'sin tensión'}
                    </div>
                  </td>
                  <td className="p-2.5">{c.esperado.incluye.map(nombreHilo).join(', ')}</td>
                  <td className="p-2.5 text-slate-600">{c.esperado.excluye.map(nombreHilo).join(', ') || '—'}</td>
                  <td className="p-2.5 text-slate-600">{(c.esperado.advertidos ?? []).map(nombreHilo).join(', ') || '—'}</td>
                  <td className={`p-2.5 font-medium ${ok ? 'text-quirofano-700' : 'text-red-700'}`}>{ok ? '✓ Correcto' : '✕ Falla'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
