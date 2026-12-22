import { useState } from 'react'
import { Link } from 'react-router'
import { tecnicas } from '../content'
import { formatoMm } from '../content/formato'
import { aCSV, coincide, guardarPruebas, leerPruebas, PRUEBAS_NECESARIAS, resumirValidacion, TOLERANCIA_MM } from '../medicion/validacion'
import { CabeceraNudos } from './NudosPage'

const conSigno = (v: number) => `${v > 0 ? '+' : ''}${formatoMm(v)}`

export default function ValidacionPage() {
  const [pruebas, setPruebas] = useState(leerPruebas)
  const bien = pruebas.filter(coincide).length
  const resumen = [
    { nombre: 'Separación entre puntos', r: resumirValidacion(pruebas, 'separacion') },
    { nombre: 'Distancia al borde', r: resumirValidacion(pruebas, 'borde') },
  ]
  const descargar = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', aCSV(pruebas)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'suturavis-validacion.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-6">
      <CabeceraNudos titulo="Foto contra regla">
        <p>
          Antes de dar puntajes, la medición por foto se compara con la regla en {PRUEBAS_NECESARIAS} suturas. Una sutura coincide si
          ninguna de sus medidas se aparta más de {TOLERANCIA_MM} mm.
        </p>
      </CabeceraNudos>

      <section className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-5">
        <p className="text-xl font-semibold text-quirofano-900 tabular-nums">{pruebas.length} de {PRUEBAS_NECESARIAS} suturas medidas</p>
        <progress value={Math.min(pruebas.length, PRUEBAS_NECESARIAS)} max={PRUEBAS_NECESARIAS} aria-label="Suturas medidas" className="h-2 w-full accent-quirofano-600" />
        {pruebas.length > 0 && <p className="text-sm text-slate-700">{bien} {bien === 1 ? 'coincide' : 'coinciden'} con la regla y {pruebas.length - bien} no.</p>}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link to="/nudos-y-suturas/medir?prueba=1" className="rounded-full bg-quirofano-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800">Medir una sutura de prueba</Link>
          {pruebas.length > 0 && <button type="button" onClick={descargar} className="rounded-full px-4 py-2.5 text-sm text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50">Descargar los datos (CSV)</button>}
        </div>
        <p className="text-xs text-acero">Las pruebas se guardan solo en este navegador. Descárgalas antes de borrar los datos de navegación.</p>
      </section>

      {pruebas.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border border-quirofano-100 bg-white">
            <table className="w-full min-w-[520px] text-left text-sm tabular-nums">
              <thead className="bg-quirofano-50 text-quirofano-800">
                <tr>
                  <th className="px-3 py-2 font-medium">Medida</th>
                  <th className="px-3 py-2 font-medium">Comparaciones</th>
                  <th className="px-3 py-2 font-medium">Diferencia media</th>
                  <th className="px-3 py-2 font-medium">Tendencia (foto − regla)</th>
                  <th className="px-3 py-2 font-medium">Peor caso</th>
                </tr>
              </thead>
              <tbody>
                {resumen.map(({ nombre, r }) => (
                  <tr key={nombre} className="border-t border-quirofano-50">
                    <td className="px-3 py-2 font-medium">{nombre}</td>
                    <td className="px-3 py-2">{r?.n ?? 0}</td>
                    <td className="px-3 py-2">{r ? formatoMm(r.error) : '—'}</td>
                    <td className="px-3 py-2">{r ? conSigno(r.sesgo) : '—'}</td>
                    <td className="px-3 py-2">{r ? formatoMm(r.peor) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ol className="space-y-2">
            {pruebas.map((p, i) => (
              <li key={p.id} className="rounded-xl border border-quirofano-100 bg-white p-3 text-sm">
                <details>
                  <summary className="cursor-pointer">
                    <span className="font-medium">Sutura {i + 1}</span> · {tecnicas.find((t) => t.id === p.tecnica)?.nombre} · {p.fecha} ·{' '}
                    <span className={coincide(p) ? 'text-quirofano-600' : 'font-medium text-rose-700'}>{coincide(p) ? 'coincide' : 'no coincide'}</span>
                  </summary>
                  <table className="mt-3 w-full max-w-md text-left tabular-nums">
                    <thead className="text-acero">
                      <tr><th className="py-1 font-medium">Medida</th><th className="font-medium">Foto</th><th className="font-medium">Regla</th><th className="font-medium">Diferencia</th></tr>
                    </thead>
                    <tbody>
                      {p.comparaciones.map((c) => (
                        <tr key={c.tipo + c.donde} className={Math.abs(c.app - c.regla) > TOLERANCIA_MM ? 'text-rose-700' : ''}>
                          <td className="py-1">{c.tipo === 'borde' ? `Borde ${c.donde}` : `Separación ${c.donde}`}</td>
                          <td>{formatoMm(c.app)}</td>
                          <td>{formatoMm(c.regla)}</td>
                          <td>{conSigno(c.app - c.regla)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button
                    type="button"
                    onClick={() => {
                      const resto = pruebas.filter((x) => x.id !== p.id)
                      if (guardarPruebas(resto)) setPruebas(resto)
                    }}
                    className="mt-3 text-rose-700 underline"
                  >
                    Borrar esta prueba
                  </button>
                </details>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
