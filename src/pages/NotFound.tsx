import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold text-quirofano-900">No encontramos esta página</h1>
      <Link to="/" className="text-sm text-quirofano-600 underline">
        Ir al inicio
      </Link>
    </div>
  )
}
