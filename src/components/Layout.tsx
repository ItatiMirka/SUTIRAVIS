import { Link, NavLink, Outlet, useLocation } from 'react-router'
import matraz from '../assets/logo-dra-italab-matraz.webp'
import { MODULOS } from '../data/modulos'

function Logo() {
  return (
    <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#0f3d3e" />
      <path d="M14 42 A20 20 0 0 1 50 30" fill="none" stroke="#e8f1ef" strokeWidth="5" strokeLinecap="round" />
      <circle cx="14" cy="42" r="4.5" fill="#e8f1ef" />
      <path d="M50 30 l4 -7" stroke="#5fd3b6" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export default function Layout() {
  const { pathname, search } = useLocation()
  // El formulario anota desde qué página se abrió: ayuda a encontrar el error del que avisan.
  const comentarios = pathname === '/' || pathname === '/comentarios' ? '/comentarios' : `/comentarios?desde=${encodeURIComponent(pathname + search)}`
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-quirofano-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <Logo />
            <span className="text-lg font-semibold tracking-wide text-quirofano-900">SUTURAVIS</span>
          </Link>
          <NavLink
            to="/progreso"
            className={({ isActive }) =>
              `ml-auto rounded-full px-3 py-1.5 text-sm ring-1 transition-colors ${
                isActive ? 'bg-quirofano-600 text-white ring-quirofano-600' : 'text-quirofano-800 ring-quirofano-200 hover:bg-quirofano-50'
              }`
            }
          >
            Mi progreso
          </NavLink>
        </div>
        <nav aria-label="Módulos" className="mx-auto max-w-6xl overflow-x-auto px-4 pb-2">
          <ul className="flex gap-1 text-sm whitespace-nowrap">
            {MODULOS.map((m) => (
              <li key={m.ruta}>
                <NavLink
                  to={`/${m.ruta}`}
                  className={({ isActive }) =>
                    `inline-block rounded-full px-3 py-1.5 transition-colors ${
                      isActive
                        ? 'bg-quirofano-900 text-white'
                        : 'text-quirofano-800 hover:bg-quirofano-100'
                    }`
                  }
                >
                  {m.titulo}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-quirofano-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
          <img src={matraz} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
          <div className="space-y-1">
            <p className="text-sm text-quirofano-900">
              Realizado por una doctora. Producido por: <strong className="font-semibold">Dra.ItaLab</strong>
            </p>
            <p className="text-xs text-acero">
              Contenido con fines educativos. No reemplaza el criterio clínico ni las indicaciones del fabricante.
            </p>
            <nav aria-label="Comentarios e información legal" className="flex flex-wrap gap-x-4 text-sm">
              <Link to={comentarios} className="py-1 font-medium text-quirofano-600 underline">Deja tus comentarios</Link>
              <Link to="/privacidad" className="py-1 text-quirofano-600 underline">Política de privacidad</Link>
              <Link to="/terminos" className="py-1 text-quirofano-600 underline">Términos de uso</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}
