import { Link } from 'react-router'
import logo from '../assets/logo-dra-italab.webp'
import { MODULOS } from '../data/modulos'

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-8 rounded-2xl bg-quirofano-900 px-6 py-8 text-white sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold sm:text-4xl">Suturas en 3D, de la aguja al nudo</h1>
          <p className="mt-3 max-w-2xl text-quirofano-100 sm:text-lg">
            Agujas, hilos, instrumental, nudos y suturas que puedes girar y recorrer paso a paso,
            para estudiantes de toda el área de salud.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/agujas"
              className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-quirofano-900 hover:bg-quirofano-100"
            >
              Ver los tipos de agujas en 3D
            </Link>
            <Link
              to="/agujas/envases/foto"
              className="rounded-full px-5 py-2.5 text-sm font-medium text-white ring-1 ring-white/60 hover:bg-white/10"
            >
              Subir la foto de un envase
            </Link>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 lg:flex-col lg:text-center">
          <img src={logo} alt="Logo de Dra.ItaLab" width={176} height={176} className="h-28 w-28 rounded-2xl lg:h-44 lg:w-44" />
          <p className="text-sm text-quirofano-100">
            Realizado por una doctora
            <span className="mt-1 block">
              Producido por: <strong className="font-semibold text-white">Dra.ItaLab</strong>
            </span>
          </p>
        </div>
      </section>

      <section aria-labelledby="titulo-modulos">
        <h2 id="titulo-modulos" className="mb-4 text-lg font-semibold text-quirofano-900">
          Módulos
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULOS.map((m) => (
            <li key={m.ruta}>
              <Link
                to={`/${m.ruta}`}
                className="flex h-full flex-col rounded-xl border border-quirofano-100 bg-white p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-quirofano-600">Módulo {m.numero}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      m.disponible ? 'bg-quirofano-100 text-quirofano-800' : 'bg-slate-100 text-acero'
                    }`}
                  >
                    {m.disponible ? 'Vista previa' : m.fase}
                  </span>
                </div>
                <h3 className="mt-2 font-semibold text-quirofano-900">{m.titulo}</h3>
                <p className="mt-1 text-sm text-slate-600">{m.descripcion}</p>
                <p className="mt-3 text-xs text-acero">3D: {m.pieza3d}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="titulo-comentarios"
        className="flex flex-col gap-4 rounded-2xl border border-quirofano-200 bg-quirofano-100 p-6 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 id="titulo-comentarios" className="text-lg font-semibold text-quirofano-900">Deja tus comentarios</h2>
          <p className="mt-1 text-slate-700">Pide una mejora, comparte una idea o avisa si viste un error.</p>
        </div>
        <Link
          to="/comentarios"
          className="shrink-0 self-start rounded-full bg-quirofano-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800 sm:self-auto"
        >
          Escribir un comentario
        </Link>
      </section>
    </div>
  )
}
