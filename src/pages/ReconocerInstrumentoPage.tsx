import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { instrumentos } from '../content'
import { APERTURA_INICIAL } from '../data/instrumental'
import type { ControlApertura } from '../three/InstrumentoMesh'
import { CabeceraInstrumental, VisorInstrumento } from './InstrumentalPage'

/** Mezcla una lista (Fisher-Yates). */
function mezclar<T>(l: T[]): T[] {
  const r = [...l]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

/** Elige un instrumento y tres opciones más, priorizando los del mismo grupo (los que se confunden). */
function nuevaPregunta(anterior?: string) {
  const ficha = mezclar(instrumentos.filter((i) => i.id !== anterior))[0]
  const parecidos = mezclar(instrumentos.filter((i) => i.id !== ficha.id && i.grupo === ficha.grupo))
  const otros = mezclar(instrumentos.filter((i) => i.id !== ficha.id && i.grupo !== ficha.grupo))
  const opciones = mezclar([ficha, ...[...parecidos, ...otros].slice(0, 3)])
  return { ficha, opciones }
}

export default function ReconocerInstrumentoPage() {
  const [pregunta, setPregunta] = useState(() => nuevaPregunta())
  const [elegida, setElegida] = useState<string | null>(null)
  const [puntos, setPuntos] = useState({ bien: 0, total: 0 })
  const { ficha, opciones } = pregunta
  const control = useRef<ControlApertura>({ valor: APERTURA_INICIAL[ficha.modelo.tipo], animar: true })
  const acierto = elegida === ficha.id

  const responder = (id: string) => {
    if (elegida) return
    setElegida(id)
    setPuntos((p) => ({ bien: p.bien + (id === ficha.id ? 1 : 0), total: p.total + 1 }))
  }
  const siguiente = () => {
    const p = nuevaPregunta(ficha.id)
    control.current = { valor: APERTURA_INICIAL[p.ficha.modelo.tipo], animar: true }
    setPregunta(p)
    setElegida(null)
  }
  const etiqueta = useMemo(() => 'Instrumento a reconocer, en 3D', [])

  return (
    <div className="space-y-6">
      <CabeceraInstrumental titulo="Reconócelo">
        <p>Mira el instrumento en 3D, gíralo y elige su nombre. Fíjate en las mandíbulas, las puntas y el largo del mango.</p>
      </CabeceraInstrumental>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <VisorInstrumento key={ficha.id} ficha={ficha} control={control} etiqueta={etiqueta} alto="h-[46vh] min-h-[300px]" />

        <section aria-live="polite" className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-quirofano-900">¿Qué instrumento es?</h2>
            <span className="text-xs text-acero">{puntos.bien} de {puntos.total}</span>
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
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={siguiente} className="rounded-full bg-quirofano-600 px-4 py-1.5 text-white hover:bg-quirofano-800">
                  Otro instrumento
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
