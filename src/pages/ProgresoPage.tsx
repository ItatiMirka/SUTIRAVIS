import { useState } from 'react'
import { Link } from 'react-router'
import { instrumentos, tecnicas } from '../content'
import { GRUPOS_INSTRUMENTO, NOMBRE_GRUPO_INSTRUMENTO } from '../content/schema'
import { borrarHistorial, useProgreso } from '../progreso/almacen'
import {
  contarAciertos,
  contarLogrados,
  porcentaje,
  type Conteo,
  type Criterio,
  type RegistroPractica,
  type RegistroQuiz,
  type Resumen,
} from '../progreso/registros'

const RONDAS_EN_GRAFICO = 12
const FILAS_HISTORIAL = 10

const instrumentoPorId = new Map(instrumentos.map((i) => [i.id, i]))
const nombreInstrumento = (id: string) => instrumentoPorId.get(id)?.nombre ?? id
const nombreTecnica = (id: string) => tecnicas.find((t) => t.id === id)?.nombre ?? id

const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fecha = (iso: string) => formatoFecha.format(new Date(iso))

const BOTON = 'inline-block rounded-full bg-quirofano-600 px-4 py-1.5 text-sm text-white hover:bg-quirofano-800'
const BOTON_CLARO = 'inline-block rounded-full px-4 py-1.5 text-sm text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50'

function Panel({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-5">
      <div>
        <h2 className="font-semibold text-quirofano-900">{titulo}</h2>
        {nota && <p className="mt-0.5 text-sm text-acero">{nota}</p>}
      </div>
      {children}
    </section>
  )
}

function Cifra({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-2xl border border-quirofano-100 bg-white p-4">
      <dt className="text-sm text-acero">{etiqueta}</dt>
      <dd className="mt-1 text-2xl font-semibold text-quirofano-900">{valor}</dd>
      {detalle && <dd className="text-xs text-acero">{detalle}</dd>}
    </div>
  )
}

/** Una columna por ronda, de 0 a 100 %. Al tocar o enfocar una se lee su detalle debajo. */
function Evolucion({ rondas }: { rondas: RegistroQuiz[] }) {
  const ultimas = rondas.slice(-RONDAS_EN_GRAFICO)
  const [elegida, setElegida] = useState<string | null>(null)
  const activa = ultimas.find((r) => r.id === elegida) ?? ultimas[ultimas.length - 1]
  const lectura = (r: RegistroQuiz) =>
    `${fecha(r.inicio)}: ${contarAciertos(r)} de ${r.respuestas.length} (${porcentaje(contarAciertos(r), r.respuestas.length)} %)`

  return (
    <div>
      <div className="flex gap-2">
        <div aria-hidden="true" className="flex h-36 w-10 flex-col justify-between text-right text-xs leading-none text-acero">
          <span>100 %</span>
          <span>50 %</span>
          <span>0 %</span>
        </div>
        <div className="relative h-36 flex-1">
          <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
            <span className="border-t border-slate-200" />
            <span className="border-t border-slate-200" />
            <span className="border-t border-slate-300" />
          </div>
          <ul className="relative flex h-full">
            {ultimas.map((r) => (
              <li key={r.id} className="h-full max-w-14 flex-1">
                <button
                  type="button"
                  aria-label={lectura(r)}
                  aria-pressed={r === activa}
                  onClick={() => setElegida(r.id)}
                  onFocus={() => setElegida(r.id)}
                  onMouseEnter={() => setElegida(r.id)}
                  className="flex h-full w-full items-end justify-center px-0.5"
                >
                  <span
                    className={`block w-full max-w-6 rounded-t ${r === activa ? 'bg-quirofano-800' : 'bg-quirofano-400'}`}
                    style={{ height: `max(2px, ${porcentaje(contarAciertos(r), r.respuestas.length)}%)` }}
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-700">{lectura(activa)}</p>
    </div>
  )
}

/** Aciertos por grupo de instrumentos, del más flojo al más firme. */
function PorGrupo({ porPregunta }: { porPregunta: Resumen['porPregunta'] }) {
  const grupos = GRUPOS_INSTRUMENTO.map((grupo) => {
    const c: Conteo = { bien: 0, total: 0 }
    for (const [id, n] of porPregunta) {
      if (instrumentoPorId.get(id)?.grupo !== grupo) continue
      c.bien += n.bien
      c.total += n.total
    }
    return { grupo, ...c }
  })
    .filter((g) => g.total > 0)
    .sort((a, b) => a.bien / a.total - b.bien / b.total)

  return (
    <ul className="space-y-3 text-sm">
      {grupos.map((g) => (
        <li key={g.grupo}>
          <div className="flex justify-between gap-3">
            <span>{NOMBRE_GRUPO_INSTRUMENTO[g.grupo]}</span>
            <span className="text-acero tabular-nums">{g.bien} de {g.total}</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-quirofano-100">
            <div className="h-full rounded-r-full bg-quirofano-600" style={{ width: `${porcentaje(g.bien, g.total)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function Confusiones({ confusiones }: { confusiones: Resumen['confusiones'] }) {
  if (confusiones.length === 0) return <p className="text-sm text-slate-700">Ninguna confusión hasta ahora.</p>
  return (
    <ul className="divide-y divide-quirofano-100 text-sm">
      {confusiones.slice(0, 5).map((c) => (
        <li key={`${c.pregunta} ${c.elegida}`} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <span>
            Era{' '}
            <Link to={`/instrumental?instrumento=${c.pregunta}`} className="font-medium text-quirofano-800 underline">
              {nombreInstrumento(c.pregunta)}
            </Link>{' '}
            y elegiste{' '}
            <Link to={`/instrumental?instrumento=${c.elegida}`} className="font-medium text-quirofano-800 underline">
              {nombreInstrumento(c.elegida)}
            </Link>
          </span>
          <span className="shrink-0 text-acero">{c.veces === 1 ? '1 vez' : `${c.veces} veces`}</span>
        </li>
      ))}
    </ul>
  )
}

const numero = new Intl.NumberFormat('es', { maximumFractionDigits: 1 })

function textoCriterio(c: Criterio, foto: boolean) {
  if (foto) return c.valor === null ? 'No se pudo medir' : `${numero.format(c.valor)}${c.unidad === '°' ? '°' : ` ${c.unidad ?? ''}`}`
  return c.logrado === null ? 'No se ve en el video' : c.logrado ? 'Logrado' : 'Por mejorar'
}

function FilaPractica({ r }: { r: RegistroPractica }) {
  const foto = r.modo === 'foto'
  const { logrados, evaluados } = contarLogrados(r.criterios)
  return (
    <details>
      <summary className="cursor-pointer">
        <span className="font-medium text-quirofano-900">Práctica: {nombreTecnica(r.tecnica)}</span>
        <span className="text-acero">
          {' '}· {fecha(r.inicio)} · {foto ? 'medición en foto' : `${logrados} de ${evaluados} criterios logrados`}
        </span>
      </summary>
      <div className="mt-2 space-y-2 pl-4">
        <dl className="space-y-1">
          {r.criterios.map((c) => (
            <div key={c.id} className="flex justify-between gap-4">
              <dt>{c.nombre}</dt>
              <dd className="shrink-0 text-acero">{textoCriterio(c, foto)}</dd>
            </div>
          ))}
        </dl>
        {r.errores.length > 0 && <p>Errores: {r.errores.join('; ')}.</p>}
        {r.notas && <p>Notas: {r.notas}</p>}
        <Link to={`/nudos-y-suturas?tecnica=${r.tecnica}`} className="inline-block text-quirofano-800 underline">
          Repasar la animación
        </Link>
      </div>
    </details>
  )
}

function FilaQuiz({ r }: { r: RegistroQuiz }) {
  const incompleta = r.respuestas.length < r.total
  return (
    <p>
      <span className="font-medium text-quirofano-900">Quiz: Reconócelo</span>
      <span className="text-acero">
        {' '}· {fecha(r.inicio)} · {contarAciertos(r)} de {r.respuestas.length} aciertos{incompleta && ' (ronda sin terminar)'}
      </span>
    </p>
  )
}

function Historial({ rondas, practicas }: Pick<Resumen, 'rondas' | 'practicas'>) {
  const [todo, setTodo] = useState(false)
  const filas = [...rondas, ...practicas].sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio))
  return (
    <>
      <ul className="divide-y divide-quirofano-100 text-sm">
        {(todo ? filas : filas.slice(0, FILAS_HISTORIAL)).map((r) => (
          <li key={r.id} className="py-2.5 first:pt-0 last:pb-0">
            {r.tipo === 'quiz' ? <FilaQuiz r={r} /> : <FilaPractica r={r} />}
          </li>
        ))}
      </ul>
      {!todo && filas.length > FILAS_HISTORIAL && (
        <button type="button" onClick={() => setTodo(true)} className={BOTON_CLARO}>
          Ver las {filas.length} actividades
        </button>
      )}
    </>
  )
}

function BorrarHistorial() {
  const [confirmar, setConfirmar] = useState(false)
  if (!confirmar) {
    return (
      <button type="button" onClick={() => setConfirmar(true)} className="text-sm text-red-800 underline">
        Borrar mi historial
      </button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Confirmar borrado">
      <span>Se borrará todo y no se puede recuperar.</span>
      <button type="button" autoFocus onClick={() => setConfirmar(false)} className={BOTON_CLARO}>
        Cancelar
      </button>
      <button type="button" onClick={borrarHistorial} className="rounded-full bg-red-700 px-4 py-1.5 text-white hover:bg-red-800">
        Borrar todo
      </button>
    </div>
  )
}

export default function ProgresoPage() {
  const { rondas, practicas, respuestas, porPregunta, confusiones } = useProgreso()
  const vacio = rondas.length === 0 && practicas.length === 0

  return (
    <div className="space-y-6">
      <header className="max-w-3xl space-y-3">
        <h1 className="text-2xl font-semibold text-quirofano-900">Mi progreso</h1>
        <p className="text-slate-700">
          Tus quizzes y prácticas, y lo que conviene repasar. Se guarda solo en este navegador, sin cuenta: si borras sus
          datos o cambias de dispositivo, empieza de cero.
        </p>
        <p className="text-sm text-acero">
          En iPhone y iPad, Safari puede borrarlo si pasas varios días sin entrar. Para conservarlo, agrega la web a la
          pantalla de inicio y ábrela desde ahí.
        </p>
      </header>

      {vacio ? (
        <section className="space-y-4 rounded-2xl border border-quirofano-100 bg-white p-6">
          <p className="text-slate-700">Todavía no hay actividades. Haz una ronda de Reconócelo y aquí verás tus aciertos.</p>
          <Link to="/instrumental/reconocer" className={BOTON}>Empezar una ronda</Link>
        </section>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cifra
              etiqueta="Aciertos"
              valor={respuestas.total ? `${porcentaje(respuestas.bien, respuestas.total)} %` : '–'}
              detalle={respuestas.total ? `${respuestas.bien} de ${respuestas.total} respuestas` : 'Sin respuestas aún'}
            />
            <Cifra etiqueta="Rondas de quiz" valor={String(rondas.length)} />
            <Cifra etiqueta="Instrumentos vistos" valor={String(porPregunta.size)} detalle={`de ${instrumentos.length}`} />
            <Cifra etiqueta="Prácticas" valor={String(practicas.length)} />
          </dl>

          {rondas.length > 0 && (
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <div className="space-y-5">
                {rondas.length > 1 && (
                  <Panel titulo="Aciertos por ronda" nota={rondas.length > RONDAS_EN_GRAFICO ? `Las últimas ${RONDAS_EN_GRAFICO} rondas.` : undefined}>
                    <Evolucion rondas={rondas} />
                  </Panel>
                )}
                <Panel titulo="Lo que más confundes" nota="Toca un nombre para ver su ficha.">
                  <Confusiones confusiones={confusiones} />
                </Panel>
              </div>
              <Panel titulo="Aciertos por grupo" nota="Primero, lo que más conviene repasar.">
                <PorGrupo porPregunta={porPregunta} />
              </Panel>
            </div>
          )}

          <Panel titulo="Historial">
            <Historial rondas={rondas} practicas={practicas} />
          </Panel>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link to="/instrumental/reconocer" className={BOTON}>Hacer otra ronda</Link>
            <BorrarHistorial />
          </div>
        </>
      )}
    </div>
  )
}
