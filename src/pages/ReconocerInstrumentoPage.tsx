import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { instrumentos } from '../content'
import { ESPECIALIDADES, NOMBRE_ESPECIALIDAD, type Especialidad } from '../content/schema'
import { APERTURA_INICIAL } from '../data/instrumental'
import { guardarRegistro, nuevoId } from '../progreso/almacen'
import { contarAciertos, type RegistroQuiz } from '../progreso/registros'
import type { ControlApertura } from '../three/InstrumentoMesh'
import { CabeceraInstrumental, VisorInstrumento } from './InstrumentalPage'

const PREGUNTAS_POR_RONDA = 10

const nuevaRonda = (): RegistroQuiz => ({
  tipo: 'quiz',
  id: nuevoId(),
  actividad: 'reconocer-instrumentos',
  inicio: new Date().toISOString(),
  total: PREGUNTAS_POR_RONDA,
  respuestas: [],
})

/** Mezcla una lista (Fisher-Yates). */
function mezclar<T>(l: T[]): T[] {
  const r = [...l]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

type Tema = Especialidad | 'todos'

/** Especialidades con instrumentos suficientes para una ronda sin repetir. */
const TEMAS = ESPECIALIDADES.filter((e) => instrumentos.filter((i) => i.especialidades.includes(e)).length >= PREGUNTAS_POR_RONDA)

/** Elige un instrumento del tema y tres opciones más, priorizando los del mismo grupo (los que se confunden). */
function nuevaPregunta(tema: Tema, yaVistos: string[] = []) {
  const delTema = tema === 'todos' ? instrumentos : instrumentos.filter((i) => i.especialidades.includes(tema))
  const ficha = mezclar(delTema.filter((i) => !yaVistos.includes(i.id)))[0]
  const parecidos = mezclar(instrumentos.filter((i) => i.id !== ficha.id && i.grupo === ficha.grupo))
  const otros = mezclar(delTema.filter((i) => i.id !== ficha.id && i.grupo !== ficha.grupo))
  const opciones = mezclar([ficha, ...[...parecidos, ...otros].slice(0, 3)])
  return { ficha, opciones }
}

export default function ReconocerInstrumentoPage() {
  const [tema, setTema] = useState<Tema>('todos')
  const [pregunta, setPregunta] = useState(() => nuevaPregunta('todos'))
  const [elegida, setElegida] = useState<string | null>(null)
  const [ronda, setRonda] = useState(nuevaRonda)
  const { ficha, opciones } = pregunta
  const control = useRef<ControlApertura>({ valor: APERTURA_INICIAL[ficha.modelo.tipo], animar: true })
  const acierto = elegida === ficha.id
  const terminada = ronda.respuestas.length >= ronda.total
  // Mientras se lee la respuesta, la pregunta actual ya está contada.
  const numero = ronda.respuestas.length + (elegida ? 0 : 1)

  const responder = (id: string) => {
    if (elegida) return
    setElegida(id)
    // Se guarda en cada respuesta: una ronda a medias también cuenta en el progreso.
    const r = { ...ronda, respuestas: [...ronda.respuestas, { pregunta: ficha.id, elegida: id }] }
    setRonda(r)
    guardarRegistro(r)
  }
  const mostrar = (p: ReturnType<typeof nuevaPregunta>) => {
    control.current = { valor: APERTURA_INICIAL[p.ficha.modelo.tipo], animar: true }
    setPregunta(p)
    setElegida(null)
  }
  const siguiente = () => {
    if (terminada) setRonda(nuevaRonda())
    mostrar(nuevaPregunta(tema, terminada ? [ficha.id] : ronda.respuestas.map((r) => r.pregunta)))
  }
  // Cambiar de tema empieza una ronda nueva.
  const cambiarTema = (t: Tema) => {
    setTema(t)
    setRonda(nuevaRonda())
    mostrar(nuevaPregunta(t))
  }
  const etiqueta = useMemo(() => 'Instrumento a reconocer, en 3D', [])

  return (
    <div className="space-y-6">
      <CabeceraInstrumental titulo="Reconócelo">
        <p>Mira el instrumento en 3D, gíralo y elige su nombre. Fíjate en las mandíbulas, las puntas y el largo del mango.
          Cada ronda tiene {PREGUNTAS_POR_RONDA} preguntas y queda guardada en <Link to="/progreso" className="underline">Mi progreso</Link>.
        </p>
      </CabeceraInstrumental>

      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-acero">Instrumentos de la ronda</span>
        <select value={tema} onChange={(e) => cambiarTema(e.target.value as Tema)} className="rounded-lg border border-quirofano-200 bg-white px-2 py-1">
          <option value="todos">Todos</option>
          {TEMAS.map((e) => <option key={e} value={e}>{NOMBRE_ESPECIALIDAD[e]}</option>)}
        </select>
      </label>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <VisorInstrumento key={ficha.id} ficha={ficha} control={control} etiqueta={etiqueta} alto="h-[46vh] min-h-[300px]" />

        <section aria-live="polite" className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-quirofano-900">¿Qué instrumento es?</h2>
            <span className="text-xs text-acero">Pregunta {numero} de {ronda.total}</span>
          </div>
          <ul className="space-y-2">
            {opciones.map((o) => {
              const estado = !elegida ? '' : o.id === ficha.id ? 'bien' : o.id === elegida ? 'mal' : 'resto'
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    disabled={Boolean(elegida)}
                    onClick={() => responder(o.id)}
                    className={`w-full rounded-xl px-4 py-2.5 text-left text-sm ring-1 transition-colors ${
                      estado === 'bien'
                        ? 'bg-quirofano-600 text-white ring-quirofano-600'
                        : estado === 'mal'
                          ? 'bg-red-50 text-red-800 ring-red-200'
                          : estado === 'resto'
                            ? 'text-slate-400 ring-slate-100'
                            : 'ring-quirofano-200 hover:bg-quirofano-50'
                    }`}
                  >
                    {o.nombre}
                  </button>
                </li>
              )
            })}
          </ul>
          {elegida && (
            <div className="space-y-3 text-sm">
              <p className={acierto ? 'text-quirofano-800' : 'text-red-800'}>
                {acierto ? '¡Correcto!' : `Es ${ficha.nombre}.`} {ficha.resumen}
              </p>
              {terminada && (
                <p className="rounded-xl bg-quirofano-50 px-4 py-3 text-quirofano-900">
                  <strong>Ronda terminada:</strong> {contarAciertos(ronda)} de {ronda.total} aciertos.{' '}
                  <Link to="/progreso" className="underline">Ver mi progreso</Link>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={siguiente} className="rounded-full bg-quirofano-600 px-4 py-1.5 text-white hover:bg-quirofano-800">
                  {terminada ? 'Otra ronda' : 'Siguiente'}
                </button>
                <Link to={`/instrumental?instrumento=${ficha.id}`} className="rounded-full px-4 py-1.5 text-quirofano-700 ring-1 ring-quirofano-200 hover:bg-quirofano-50">
                  Ver su ficha
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
