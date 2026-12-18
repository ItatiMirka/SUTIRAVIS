import { fuentesDe } from '../content'
import { NOMBRE_TIPO_FUENTE } from '../content/schema'

export default function ListaFuentes({ ids }: { ids: string[] }) {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-xs text-slate-600">
      {fuentesDe(ids).map((f) => (
        <li key={f.id}>
          <a href={f.url} target="_blank" rel="noreferrer" className="text-quirofano-600 underline">
            {f.titulo}
          </a>
          . {f.autoria.replace(/\.$/, '')}. {f.fecha}.{' '}
          <span
            className={`ml-1 rounded px-1.5 py-0.5 ${
              f.tipo === 'fabricante' ? 'bg-amber-50 text-amber-800' : 'bg-quirofano-50 text-quirofano-800'
            }`}
          >
            {NOMBRE_TIPO_FUENTE[f.tipo]}
          </span>
        </li>
      ))}
    </ol>
  )
}
