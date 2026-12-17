import type { z } from 'zod'
import type { Revision } from '../content/schema'

/** Etiqueta que dice si un contenido clínico ya fue revisado y por quién. */
export default function EstadoRevision({ revision: r }: { revision: z.infer<typeof Revision> }) {
  return r.estado === 'revisado' ? (
    <span className="rounded-full bg-quirofano-100 px-2.5 py-0.5 text-xs text-quirofano-800">
      Revisado por {r.revisadoPor} ({r.fecha})
    </span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800">
      Borrador: pendiente de revisión clínica
    </span>
  )
}
