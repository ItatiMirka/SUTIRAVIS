import { Link } from 'react-router'
import type { Modulo } from '../data/modulos'

export default function ModulePlaceholder({ modulo }: { modulo: Modulo }) {
  return (
    <article className="max-w-2xl space-y-4">
      <p className="text-sm font-medium text-quirofano-600">Módulo {modulo.numero}</p>
      <h1 className="text-2xl font-semibold text-quirofano-900">{modulo.titulo}</h1>
      <p className="text-slate-700">{modulo.descripcion}</p>
      <div className="rounded-xl border border-dashed border-quirofano-200 bg-white p-5 text-sm text-slate-600">
        <p>
          <strong className="text-quirofano-900">En construcción ({modulo.fase}).</strong> Pieza 3D prevista:{' '}
          {modulo.pieza3d}
        </p>
      </div>
      <Link to="/" className="inline-block text-sm text-quirofano-600 underline">
        Volver al inicio
      </Link>
    </article>
  )
}
