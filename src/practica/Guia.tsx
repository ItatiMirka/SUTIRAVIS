import { useEffect, useRef } from 'react'
import type { FichaTecnica } from '../content/schema'
import type { Senal } from './guiaDosManos'
import { useGuia, type GuiaViva } from './guiaViva'
import { yemas, type Punto } from './rasgos'
import { decir } from './voz'

/** Señala sobre el video la mano que hay que corregir. Nada más: si está todo bien, no dibuja. */
export function SenalSobreVideo({ guia, zurda, espejo }: { guia: GuiaViva; zurda: boolean; espejo: boolean }) {
  const e = useGuia(guia, (g) => g.estado)
  const senal = e.aviso?.senal
  if (!senal || e.terminada) return null
  const lado = (senal.mano === 'corto') !== zurda ? 'der' : 'izq'
  const mano = e.manos[lado]
  if (!mano) return null
  const otra = e.manos[lado === 'der' ? 'izq' : 'der']
  const { alto, ancho } = guia
  const c = yemas(mano)
  const flecha = senal.tipo === 'mover' ? direccion(senal, c, otra && yemas(otra), e.sentido, lado === 'der') : null
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${ancho} ${alto}`} className={`pointer-events-none absolute inset-0 h-full w-full ${espejo ? '-scale-x-100' : ''}`}>
      <g transform={`scale(${alto})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[['#0f172a', 0.022], ['#fbbf24', 0.012]].map(([color, w]) => (
          <g key={color} stroke={color as string} strokeWidth={w as number}>
            {flecha ? (
              <path d={flecha} />
            ) : (
              <circle cx={c.x} cy={c.y} r={0.07} />
            )}
          </g>
        ))}
      </g>
    </svg>
  )
}

/** Flecha que sale de las yemas hacia donde hay que llevar la mano. */
function direccion(s: Extract<Senal, { tipo: 'mover' }>, de: Punto, otra: Punto | undefined, sentido: 1 | -1, esDerecha: boolean): string | null {
  let d: Punto
  if (s.hacia === 'mi') d = { x: 0, y: sentido }
  else if (s.hacia === 'lejos') d = { x: 0, y: -sentido }
  else if (s.hacia === 'afuera') d = { x: sentido * (esDerecha ? 1 : -1), y: 0 }
  else if (otra) d = { x: otra.x - de.x, y: otra.y - de.y }
  else return null
  const n = Math.hypot(d.x, d.y) || 1
  const u = { x: d.x / n, y: d.y / n }
  const a = { x: de.x + u.x * 0.05, y: de.y + u.y * 0.05 }
  const b = { x: de.x + u.x * 0.2, y: de.y + u.y * 0.2 }
  const ala = (s2: number) => `${b.x - u.x * 0.05 + s2 * u.y * 0.04},${b.y - u.y * 0.05 - s2 * u.x * 0.04}`
  return `M${a.x},${a.y} L${b.x},${b.y} M${ala(1)} L${b.x},${b.y} L${ala(-1)}`
}

/** Dice en voz alta cada indicación nueva y cada corrección. */
function useEnVozAlta(guia: GuiaViva, voz: SpeechSynthesisVoice | null) {
  const i = useGuia(guia, (g) => g.estado.i)
  const lista = useGuia(guia, (g) => g.fase === 'lista')
  const terminada = useGuia(guia, (g) => g.estado.terminada)
  const aviso = useGuia(guia, (g) => g.estado.aviso?.texto ?? null)
  const dicho = useRef('')
  useEffect(() => {
    if (!voz || !lista) return
    dicho.current = ''
    decir(terminada ? 'Terminaste el nudo.' : guia.hitos[i].indicacion, voz)
  }, [voz, lista, terminada, guia, i])
  useEffect(() => {
    if (!voz || !aviso || dicho.current === aviso) return
    // Un aviso que va y viene no se repite dentro del mismo momento.
    dicho.current = aviso
    decir(aviso, voz)
  }, [voz, aviso])
}

const secundario = 'rounded-lg px-3 py-2 text-sm ring-1 ring-quirofano-200 hover:bg-quirofano-50 disabled:opacity-40'
const primario = 'rounded-lg bg-quirofano-600 px-4 py-2 text-sm font-semibold text-white hover:bg-quirofano-800'

/** La indicación del momento, qué falta y qué corregir. */
export function PanelGuia({ guia, ficha, voz }: { guia: GuiaViva; ficha: FichaTecnica; voz: SpeechSynthesisVoice | null }) {
  const fase = useGuia(guia, (g) => g.fase)
  const e = useGuia(guia, (g) => g.estado)
  useEnVozAlta(guia, voz)

  if (fase === 'cargando') return <p role="status" className="text-lg font-semibold text-quirofano-900">Preparando la guía… La primera vez descarga unos 20 MB.</p>
  if (e.terminada) return <Resumen guia={guia} ficha={ficha} />

  const h = guia.hitos[e.i]
  const n = guia.hitos.length
  const paso = ficha.pasos.find((p) => p.id === h.paso)
  const anterior = e.i > 0 ? guia.hitos[e.i - 1] : null
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-acero">
        <span className="shrink-0">{paso?.titulo}</span>
        <div role="progressbar" aria-label="Avance del nudo" aria-valuemin={0} aria-valuemax={n} aria-valuenow={e.i} className="h-1.5 min-w-10 flex-1 rounded-full bg-quirofano-100">
          <div className="h-full rounded-full bg-quirofano-600" style={{ width: `${(e.i / n) * 100}%` }} />
        </div>
      </div>
      <p aria-live="polite" className="text-xl leading-snug font-semibold text-quirofano-900 md:text-2xl">{h.indicacion}</p>
      {/* Alto fijo, para que los botones no salten cuando aparece un aviso. */}
      <div role="status" className="flex min-h-14 items-center">
        {e.aviso ? (
          <p className={`w-full rounded-lg px-3 py-2 font-medium ${e.aviso.tipo === 'corrige' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-800'}`}>{e.aviso.texto}</p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {h.condiciones.map((c, k) => (
              <li key={c.busca} className={`rounded-full px-3 py-1 ${e.cumple[k] ? 'bg-quirofano-600 text-white' : 'bg-quirofano-50 text-quirofano-800'}`}>
                <span aria-hidden="true">{e.cumple[k] ? '✓' : '○'}</span> {c.busca}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secundario} disabled={e.i === 0} onClick={guia.volver}>Volver uno</button>
        <button type="button" className={e.trabada ? primario : secundario} onClick={guia.seguir}>{e.trabada ? 'Ya lo hice, seguir' : 'Saltar'}</button>
        {anterior && e.resultados[e.i - 1] !== 'sin-ver' && <span className="text-sm text-quirofano-600">✓ {anterior.indicacion}</span>}
      </div>
      {h.mira && <p className="text-sm text-slate-700"><span className="font-medium">Míralo tú:</span> {h.mira}</p>}
    </div>
  )
}

function Resumen({ guia, ficha }: { guia: GuiaViva; ficha: FichaTecnica }) {
  const e = guia.estado
  const titulo = (paso: string) => ficha.pasos.find((p) => p.id === paso)?.titulo ?? paso
  const dadas = guia.hitos.flatMap((h, k) => e.correcciones[k].map((texto) => ({ id: h.id + texto, paso: titulo(h.paso), texto })))
  const sinVer = guia.hitos.filter((_, k) => e.resultados[k] === 'sin-ver')
  return (
    <div className="space-y-3 text-sm text-slate-700">
      <p className="text-xl font-semibold text-quirofano-900 md:text-2xl">Terminaste el nudo</p>
      <p>La cámara no ve el hilo. Mira tú si las lazadas quedaron planas y apretadas, y si el nudo es cuadrado.</p>
      {dadas.length > 0 ? (
        <div>
          <h3 className="font-semibold text-quirofano-900">Dónde te corrigió la guía</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">{dadas.map((d) => <li key={d.id}><span className="font-medium">{d.paso}.</span> {d.texto}</li>)}</ul>
        </div>
      ) : (
        <p>La guía no tuvo que corregirte.</p>
      )}
      {sinVer.length > 0 && (
        <div>
          <h3 className="font-semibold text-quirofano-900">Lo que la cámara no llegó a ver</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">{sinVer.map((h) => <li key={h.id}><span className="font-medium">{titulo(h.paso)}.</span> {h.indicacion}</li>)}</ul>
        </div>
      )}
      <button type="button" className={primario} onClick={guia.repetir}>Repetir el nudo</button>
    </div>
  )
}
