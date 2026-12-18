import type { FichaHilo } from '../content/schema'
import { diasTexto } from '../content/formato'

const MAX = 240
const TICKS = [0, 30, 60, 90, 120, 180, 240]
const pct = (d: number) => `${(Math.min(d, MAX) / MAX) * 100}%`

/**
 * Cuánto sostiene cada hilo y cuándo desaparece, en una escala de días común.
 * Tramo oscuro: hasta perder la mitad de la fuerza. Medio: hasta perderla toda.
 * Claro: el hilo sigue en el tejido hasta absorberse.
 */
export default function LineaTiempoHilos({ hilos }: { hilos: FichaHilo[] }) {
  return (
    <figure className="space-y-3">
      <div className="space-y-3">
        {hilos.map((h) => (
          <div key={h.id}>
            <p className="mb-1 text-sm font-medium text-quirofano-900">{h.nombre}</p>
            <div className="relative h-5 rounded bg-slate-100" role="img" aria-label={resumen(h)}>
              {h.absorbible ? (
                <>
                  <div className="absolute inset-y-0 left-0 rounded bg-quirofano-200" style={{ width: pct(h.absorcionDias!.max) }} />
                  <div className="absolute inset-y-0 left-0 rounded bg-quirofano-400" style={{ width: pct(h.sinFuerzaDias!.max) }} />
                  <div className="absolute inset-y-0 left-0 rounded bg-quirofano-800" style={{ width: pct(h.mitadFuerzaDias!.max) }} />
                </>
              ) : (
                <div className="absolute inset-0 flex items-center rounded bg-slate-300 px-2 text-[11px] text-slate-700">
                  No se absorbe · {h.resistenciaTexto}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="relative ml-0 h-4 text-[11px] text-acero" aria-hidden="true">
        {TICKS.map((t) => (
          <span key={t} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: pct(t) }}>
            {t}
          </span>
        ))}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <Muestra clase="bg-quirofano-800" texto="Hasta perder la mitad de la fuerza" />
        <Muestra clase="bg-quirofano-400" texto="Hasta perder toda la fuerza" />
        <Muestra clase="bg-quirofano-200" texto="Sigue en el tejido hasta absorberse" />
        <span>Días después de suturar; cada barra llega al valor más alto del intervalo.</span>
      </figcaption>
    </figure>
  )
}

function Muestra({ clase, texto }: { clase: string; texto: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-sm ${clase}`} /> {texto}
    </span>
  )
}

function resumen(h: FichaHilo) {
  return h.absorbible
    ? `${h.nombre}: pierde la mitad de la fuerza en ${diasTexto(h.mitadFuerzaDias)}, toda en ${diasTexto(h.sinFuerzaDias)} y se absorbe en ${diasTexto(h.absorcionDias)}.`
    : `${h.nombre}: no se absorbe. ${h.resistenciaTexto}`
}
