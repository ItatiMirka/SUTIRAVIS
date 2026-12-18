import type { ReactNode } from 'react'
import { NOMBRE_PUNTA, type Punta } from '../content/schema'

/*
 * Símbolo de la punta, como en los envases: la punta vista de frente (su
 * sección). Arriba queda el lado interno de la curva de la aguja, así se ve
 * hacia dónde mira el filo en las cortantes.
 */

const RELLENO = {
  fill: 'currentColor',
  fillOpacity: 0.12,
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinejoin: 'round' as const,
}
const PUNTO = <circle cx={0} cy={0} r={2.6} fill="currentColor" />

/** Triángulo equilátero centrado; `arriba` = vértice hacia el lado interno de la curva. */
const triangulo = (r: number, arriba: boolean) => {
  const s = arriba ? -1 : 1
  return [0, 120, 240]
    .map((g) => {
      const a = (g * Math.PI) / 180
      return `${(Math.sin(a) * r).toFixed(2)},${(s * Math.cos(a) * r).toFixed(2)}`
    })
    .join(' ')
}

const DIBUJO: Record<Punta, ReactNode> = {
  // Redonda que termina en un punto afilado: círculo con un punto.
  conica: (
    <>
      <circle r={14} {...RELLENO} />
      {PUNTO}
    </>
  ),
  // Redonda sin punto afilado: el extremo es una cúpula.
  roma: (
    <>
      <circle r={14} {...RELLENO} />
      <circle r={7} fill="currentColor" fillOpacity={0.35} />
    </>
  ),
  cortante_convencional: (
    <>
      <polygon points={triangulo(16, true)} {...RELLENO} />
      {PUNTO}
    </>
  ),
  cortante_reversa: (
    <>
      <polygon points={triangulo(16, false)} {...RELLENO} />
      {PUNTO}
    </>
  ),
  // Cuerpo redondo con un pequeño trocar triangular en el extremo.
  conica_cortante: (
    <>
      <circle r={14} {...RELLENO} />
      <polygon points={triangulo(7.5, false)} fill="currentColor" />
    </>
  ),
  // Plana arriba y abajo, con filos a los costados.
  espatulada: (
    <>
      <polygon points="-17,0 -10,-6 10,-6 17,0 10,6 -10,6" {...RELLENO} />
      {PUNTO}
    </>
  ),
  diamante: (
    <>
      <polygon points="0,-15 15,0 0,15 -15,0" {...RELLENO} />
      {PUNTO}
    </>
  ),
}

/** Puntas cuyo símbolo en los envases varía según la marca. */
const SIMBOLO_DUDOSO: ReadonlySet<Punta> = new Set(['cortante_convencional', 'cortante_reversa'])

export function DibujoPunta({ punta, tamano = 48 }: { punta: Punta; tamano?: number }) {
  return (
    <svg viewBox="-20 -20 40 40" width={tamano} height={tamano} aria-hidden="true" className="shrink-0">
      {DIBUJO[punta]}
    </svg>
  )
}

/** Tarjeta para la esquina del visor: símbolo, nombre y cómo leerlo. */
export default function SimboloPunta({ punta }: { punta: Punta }) {
  return (
    <figure
      className="flex max-w-[15rem] items-center gap-2.5 rounded-xl bg-white/90 p-2 pr-3 text-quirofano-900 shadow-sm ring-1 ring-quirofano-100 backdrop-blur-sm"
    >
      <DibujoPunta punta={punta} />
      <figcaption className="min-w-0 leading-tight">
        <span className="block text-[11px] text-acero">Vista de frente; arriba, el interior de la curva</span>
        <span className="block text-sm font-semibold">{NOMBRE_PUNTA[punta]}</span>
        {SIMBOLO_DUDOSO.has(punta) && (
          <span className="mt-0.5 block text-[11px] text-amber-700">Símbolo en revisión: varía según la marca</span>
        )}
      </figcaption>
    </figure>
  )
}
