import { lazy, Suspense, useState } from 'react'
import { agujas } from '../content'
import {
  FRACCIONES,
  NOMBRE_PUNTA,
  PUNTAS,
  type Fraccion,
  type ParametrosAguja,
  type Punta,
} from '../content/schema'
import { medidasArco } from '../three/arco'

// El motor 3D se descarga solo al entrar aquí.
const Viewer3D = lazy(() => import('../three/Viewer3D'))
const NeedleMesh = lazy(() => import('../three/NeedleMesh'))

const mm = (n: number) => `${n.toLocaleString('es', { maximumFractionDigits: 1 })} mm`

export default function NeedlesPage() {
  const ficha = agujas[0]
  const [p, setP] = useState<ParametrosAguja>(ficha.parametros)
  const medidas = medidasArco(p.fraccion, p.cuerdaMm)
  const modificada = JSON.stringify(p) !== JSON.stringify(ficha.parametros)

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-quirofano-600">Módulo 1 · Vista previa</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">Agujas en 3D</h1>
        <p className="mt-1 max-w-2xl text-slate-700">
          Esta aguja no es un modelo dibujado a mano: el código la construye a partir de sus medidas.
          Cambia los valores y mira cómo cambia. Gira con un dedo y acerca con dos.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="h-[55vh] min-h-[320px] overflow-hidden rounded-2xl border border-quirofano-100 bg-[#eef3f1]">
          <Suspense
            fallback={<div className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</div>}
          >
            <Viewer3D etiqueta={`Aguja ${p.fraccion} de círculo, ${NOMBRE_PUNTA[p.punta]}, ${p.cuerdaMm} mm`}>
              <NeedleMesh parametros={p} />
            </Viewer3D>
          </Suspense>
        </div>

        <aside className="space-y-5 rounded-2xl border border-quirofano-100 bg-white p-5">
          <div>
            <h2 className="font-semibold text-quirofano-900">{modificada ? 'Aguja modificada' : ficha.nombre}</h2>
            <p className="mt-1 text-xs text-acero">
              Estado: {ficha.revision.estado === 'revisado' ? `revisado por ${ficha.revision.revisadoPor}` : 'borrador, pendiente de revisión clínica'}
            </p>
          </div>

          <fieldset className="space-y-4 text-sm">
            <legend className="mb-2 font-medium text-quirofano-800">Generador</legend>

            <label className="block">
              <span className="text-slate-700">Curvatura (fracción de círculo)</span>
              <select
                className="mt-1 w-full rounded-lg border border-quirofano-200 bg-white px-3 py-2"
                value={p.fraccion}
                onChange={(e) => setP({ ...p, fraccion: e.target.value as Fraccion })}
              >
                {FRACCIONES.map((f) => (
                  <option key={f} value={f}>{f} de círculo</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-slate-700">Punta</span>
              <select
                className="mt-1 w-full rounded-lg border border-quirofano-200 bg-white px-3 py-2"
                value={p.punta}
                onChange={(e) => setP({ ...p, punta: e.target.value as Punta })}
              >
                {PUNTAS.map((t) => (
                  <option key={t} value={t}>{NOMBRE_PUNTA[t]}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="flex justify-between text-slate-700">
                Cuerda <output>{mm(p.cuerdaMm)}</output>
              </span>
              <input
                type="range" min={6} max={40} step={1} value={p.cuerdaMm}
                className="mt-1 w-full accent-quirofano-600"
                onChange={(e) => setP({ ...p, cuerdaMm: Number(e.target.value) })}
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-slate-700">
                Diámetro del alambre <output>{p.diametroMm.toFixed(2)} mm</output>
              </span>
              <input
                type="range" min={0.2} max={1.2} step={0.05} value={p.diametroMm}
                className="mt-1 w-full accent-quirofano-600"
                onChange={(e) => setP({ ...p, diametroMm: Number(e.target.value) })}
              />
            </label>

            {modificada && (
              <button
                type="button"
                className="text-quirofano-600 underline"
                onClick={() => setP(ficha.parametros)}
              >
                Volver a la aguja original
              </button>
            )}
          </fieldset>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-quirofano-100 pt-4 text-sm">
            <dt className="text-acero">Radio de curvatura</dt>
            <dd className="text-right font-medium">{mm(medidas.radioMm)}</dd>
            <dt className="text-acero">Largo sobre la curva</dt>
            <dd className="text-right font-medium">{mm(medidas.longitudArcoMm)}</dd>
            <dt className="text-acero">Altura del arco</dt>
            <dd className="text-right font-medium">{mm(medidas.flechaMm)}</dd>
          </dl>
          <p className="text-xs text-acero">Cuadrícula: cada cuadro mide 1 mm; las líneas fuertes, 10 mm.</p>
        </aside>
      </div>

      <p className="max-w-3xl text-sm text-slate-600">{ficha.resumen}</p>
    </div>
  )
}
