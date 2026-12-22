import { Link } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import { tecnicas } from '../content'
import { animacion } from '../nudos/guiones'
import { fmt, FPS, NOMBRE_CRITICO, type Critico } from '../nudos/motor'
import { CabeceraNudos } from './NudosPage'

function dentro(c: Critico) {
  return Math.abs(c.medido - c.objetivo) <= c.tolerancia + 1e-9
}

function valor(c: Critico, n: number) {
  if (c.tipo === 'alternancia') return n === 1 ? 'alterna' : 'no alterna'
  return `${fmt(n)} ${c.unidad}`.trim()
}

/**
 * Lista de los puntos críticos de cada animación (ángulo de entrada, distancia al
 * borde, profundidad, separación y alternancia de lazadas), con el cuadro exacto
 * donde se ven, para revisarlos uno por uno y dar el visto bueno clínico.
 */
export default function RevisionNudosPage() {
  return (
    <div className="space-y-6">
      <CabeceraNudos titulo="Revisión cuadro a cuadro">
        <p>
          Cada fila es un momento crítico de una animación. «Ver el cuadro» abre el reproductor en pausa justo en ese
          cuadro, con las marcas de medida. Desde ahí se puede avanzar o retroceder de a un cuadro con las flechas del
          teclado o los botones ±1 cuadro.
        </p>
        <p className="mt-2">
          La columna «Medido» la calcula el programa a partir de la geometría de la animación, y una prueba automática
          falla si se sale de la tolerancia. Lo que falta es el ojo clínico: confirmar que lo que se ve es correcto y
          enseñable. Cuando una técnica esté revisada, su ficha pasa de «Borrador» a «Revisado».
        </p>
      </CabeceraNudos>

      {tecnicas.map((ficha) => {
        const a = animacion(ficha.id)
        const titulos = new Map(ficha.pasos.map((p) => [p.id, p.titulo]))
        return (
          <section key={ficha.id} className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold text-quirofano-900">{ficha.nombre}</h2>
              <EstadoRevision revision={ficha.revision} />
              <span className="text-xs text-acero">
                {fmt(a.duracion)} s · {Math.round(a.duracion * FPS)} cuadros · {a.criticos.length} puntos críticos
              </span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-quirofano-100 bg-white">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-quirofano-50 text-quirofano-800">
                  <tr>
                    <th className="px-3 py-2 font-medium">Qué revisar</th>
                    <th className="px-3 py-2 font-medium">Paso</th>
                    <th className="px-3 py-2 font-medium">Esperado</th>
                    <th className="px-3 py-2 font-medium">Medido</th>
                    <th className="px-3 py-2 font-medium">Cuadro</th>
                    <th className="px-3 py-2 font-medium"><span className="sr-only">Abrir</span></th>
                  </tr>
                </thead>
                <tbody>
                  {a.criticos.map((c, i) => {
                    const cuadro = Math.round(c.t * FPS)
                    const camara = c.tipo === 'alternancia' || c.tipo === 'separacion' ? 'arriba' : 'lateral'
                    return (
                      <tr key={i} className="border-t border-quirofano-50 align-top">
                        <td className="px-3 py-2">
                          <span className="font-medium text-slate-800">{NOMBRE_CRITICO[c.tipo]}</span>
                          <span className="block text-xs text-slate-600">{c.texto}</span>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{titulos.get(c.paso) ?? c.paso}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {valor(c, c.objetivo)}
                          {c.tipo !== 'alternancia' && c.tolerancia > 0 && (
                            <span className="text-xs text-acero"> ± {fmt(c.tolerancia)}</span>
                          )}
                        </td>
                        <td className={`px-3 py-2 ${dentro(c) ? 'text-quirofano-800' : 'font-semibold text-red-700'}`}>
                          {valor(c, c.medido)}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-slate-700">{cuadro}</td>
                        <td className="px-3 py-2">
                          <Link
                            to={`/nudos-y-suturas?tecnica=${ficha.id}&t=${c.t.toFixed(3)}&camara=${camara}`}
                            className="whitespace-nowrap text-quirofano-600 underline"
                          >
                            Ver el cuadro
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}
    </div>
  )
}
