import { NavLink } from 'react-router'

/** Pestañas del módulo 1: tipos de agujas y lectura de envases. */
export default function PestanasAgujas() {
  const clase = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-1.5 text-sm transition-colors ${
      isActive ? 'bg-quirofano-600 text-white' : 'bg-white text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50'
    }`
  return (
    <nav aria-label="Secciones del módulo" className="flex flex-wrap gap-2">
      <NavLink to="/agujas" end className={clase}>Tipos de agujas</NavLink>
      <NavLink to="/agujas/envases" end className={clase}>Leer el envase</NavLink>
      <NavLink to="/agujas/envases/foto" className={clase}>Leer con foto</NavLink>
    </nav>
  )
}
