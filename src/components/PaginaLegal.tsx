import { useEffect, type ReactNode } from 'react'
import { CORREO_CONTACTO, FECHA_LEGAL } from '../data/legal'

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-quirofano-900">{titulo}</h2>
      {children}
    </section>
  )
}

export function Puntos({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5">{children}</ul>
}

export function Externo({ a, children }: { a: string; children: ReactNode }) {
  return (
    <a href={a} target="_blank" rel="noreferrer" className="text-quirofano-600 underline">
      {children}
    </a>
  )
}

export function Correo() {
  return (
    <a href={`mailto:${CORREO_CONTACTO}`} className="break-words text-quirofano-600 underline">
      {CORREO_CONTACTO}
    </a>
  )
}

/** Página de texto: privacidad y términos de uso. */
export default function PaginaLegal({ titulo, resumen, children }: { titulo: string; resumen: ReactNode; children: ReactNode }) {
  // Se llega desde el pie: sin esto, la página se abriría por el final.
  // Con llaves: en Chrome scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <article className="max-w-3xl space-y-8 text-slate-700">
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold text-quirofano-900">{titulo}</h1>
        <p className="text-sm text-acero">Última actualización: {FECHA_LEGAL}</p>
        <div className="rounded-2xl border border-quirofano-100 bg-white p-5">{resumen}</div>
      </header>
      {children}
    </article>
  )
}
