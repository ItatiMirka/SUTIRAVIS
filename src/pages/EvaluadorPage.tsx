import { Link, useSearchParams } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import Pestanas from '../components/Pestanas'
import { evaluador, hilos } from '../content'
import { enlaceAguja } from '../content/enlaces'
import {
  Capa,
  EstadoHerida,
  ESTADOS,
  NOMBRE_CAPA,
  NOMBRE_ESTADO,
  NOMBRE_FORMA,
  NOMBRE_PUNTA,
  NOMBRE_TENSION,
  Tension,
  TENSIONES,
} from '../content/schema'
import { PESTANAS_EVALUADOR } from '../data/secciones'
import { capasDe, evaluar, type Entrada, type Resultado } from '../evaluador/motor'

export function AvisoEducativo() {
  return (
    <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <strong>Uso educativo.</strong> El evaluador muestra opciones razonables según las fuentes citadas, para estudiar.
      No es una indicación para un paciente: la elección final depende del criterio clínico, del paciente y del material
      disponible.
    </p>
  )
}

/** Lee la herida de la dirección; completa lo que falte con valores válidos. */
function leerEntrada(q: URLSearchParams): Entrada {
  const region = evaluador.regiones.find((r) => r.id === q.get('region'))?.id ?? evaluador.regiones[0].id
  const capas = capasDe(evaluador, region)
  const capa = Capa.safeParse(q.get('capa'))
  return {
    region,
    capa: capa.success && capas.includes(capa.data) ? capa.data : capas[0],
    estado: EstadoHerida.safeParse(q.get('estado')).data ?? 'limpia',
    tension: Tension.safeParse(q.get('tension')).data ?? 'baja',
  }
}

export default function EvaluadorPage() {
  const [q, setQ] = useSearchParams()
  const e = leerEntrada(q)
  const cambiar = (cambio: Partial<Entrada>) => {
    const n = { ...e, ...cambio }
    if (cambio.region) {
      const capas = capasDe(evaluador, n.region)
      if (!capas.includes(n.capa)) n.capa = capas[0]
    }
    setQ({ region: n.region, capa: n.capa, estado: n.estado, tension: n.tension }, { replace: true })
  }
  const r = evaluar(evaluador, hilos, e)!
  const grupos = [...new Set(evaluador.regiones.map((x) => x.grupo))]

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-medium text-quirofano-600">Módulo 3 · Evaluador de sutura</p>
        <h1 className="text-2xl font-semibold text-quirofano-900">¿Qué hilo y qué aguja?</h1>
        <p className="max-w-3xl text-slate-700">
          Describe la herida: dónde está, qué plano vas a cerrar, si está contaminada y si tiene tensión. El evaluador
          aplica reglas fijas y te muestra las opciones con su porqué, lo que conviene evitar y las fuentes.
        </p>
        <Pestanas items={PESTANAS_EVALUADOR} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <form className="space-y-5 rounded-2xl border border-quirofano-100 bg-white p-5 text-sm lg:sticky lg:top-28 lg:self-start" onSubmit={(ev) => ev.preventDefault()}>
          <label className="block">
            <span className="font-medium text-quirofano-900">1. Zona u órgano</span>
            <select
              className="mt-1.5 w-full rounded-lg border border-quirofano-200 bg-white px-3 py-2"
              value={e.region}
              onChange={(ev) => cambiar({ region: ev.target.value })}
            >
              {grupos.map((g) => (
                <optgroup key={g} label={g}>
                  {evaluador.regiones.filter((x) => x.grupo === g).map((x) => (
                    <option key={x.id} value={x.id}>{x.nombre}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <Grupo titulo="2. Plano (profundidad)">
            {capasDe(evaluador, e.region).map((c) => (
              <Opcion key={c} nombre="capa" activo={e.capa === c} onElegir={() => cambiar({ capa: c })} texto={NOMBRE_CAPA[c]} />
            ))}
          </Grupo>
          <Grupo titulo="3. Estado de la herida">
            {ESTADOS.map((s) => (
              <Opcion key={s} nombre="estado" activo={e.estado === s} onElegir={() => cambiar({ estado: s })} texto={NOMBRE_ESTADO[s]} />
            ))}
          </Grupo>
          <Grupo titulo="4. Tensión">
            {TENSIONES.map((t) => (
              <Opcion key={t} nombre="tension" activo={e.tension === t} onElegir={() => cambiar({ tension: t })} texto={NOMBRE_TENSION[t]} />
            ))}
          </Grupo>
        </form>

        <ResultadoVista r={r} e={e} />
      </div>
    </div>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="font-medium text-quirofano-900">{titulo}</legend>
      <div className="mt-1.5 space-y-1">{children}</div>
    </fieldset>
  )
}

function Opcion({ nombre, activo, onElegir, texto }: { nombre: string; activo: boolean; onElegir: () => void; texto: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 ring-1 transition-colors ${activo ? 'bg-quirofano-50 ring-quirofano-400' : 'ring-quirofano-100 hover:bg-quirofano-50'}`}>
      <input type="radio" name={nombre} checked={activo} onChange={onElegir} className="mt-0.5 accent-quirofano-600" />
      <span>{texto}</span>
    </label>
  )
}

function ResultadoVista({ r, e }: { r: Resultado; e: Entrada }) {
  const region = evaluador.regiones.find((x) => x.id === e.region)!
  const s = r.escenario
  const conRetiro = s.retiro && r.opciones.some((o) => !o.hilo.absorbible)

  return (
    <section aria-live="polite" className="min-w-0 space-y-5">
      <AvisoEducativo />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-quirofano-900">
          {region.nombre} · {NOMBRE_CAPA[e.capa].toLowerCase()}
        </h2>
        <EstadoRevision revision={s.revision} />
      </div>

      {r.avisos.length > 0 && (
        <ul className="space-y-2">
          {r.avisos.map((a) => (
            <li key={a.id} className="rounded-xl bg-quirofano-50 px-4 py-3 text-sm text-slate-800">
              <strong className="text-quirofano-900">{a.titulo}.</strong> {a.texto}
            </li>
          ))}
        </ul>
      )}

      <div>
        <h3 className="mb-2 font-semibold text-quirofano-900">Opciones ({r.opciones.length})</h3>
        <ol className="grid gap-3 xl:grid-cols-2">
          {r.opciones.map(({ opcion: o, hilo: h, advertencias }) => (
            <li key={h.id} className={`space-y-2.5 rounded-2xl border bg-white p-4 text-sm ${advertencias.length ? 'border-amber-200' : 'border-quirofano-100'}`}>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full" style={{ background: h.color.hex }} />
                <Link to={`/hilos?hilo=${h.id}`} className="font-semibold text-quirofano-900 underline decoration-quirofano-200">{h.nombre}</Link>
                <span className="ml-auto rounded-full bg-quirofano-100 px-2 py-0.5 text-xs font-medium text-quirofano-800">{o.calibres.join(' o ')}</span>
              </div>
              <p className="text-slate-700">{o.motivo}</p>
              <dl className="grid grid-cols-[70px_1fr] gap-x-2 gap-y-1">
                <dt className="text-acero">Técnica</dt>
                <dd>{o.tecnica}</dd>
                <dt className="text-acero">Aguja</dt>
                <dd>
                  {NOMBRE_FORMA[o.aguja.forma]}, punta {NOMBRE_PUNTA[o.aguja.punta].toLowerCase()}.{' '}
                  <Link to={enlaceAguja(o.aguja, { origen: 'evaluador', ficha: o.fichaAguja })} className="text-quirofano-600 underline">Verla en 3D</Link>
                </dd>
              </dl>
              {advertencias.map((a) => (
                <p key={a.id} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <strong>{a.titulo}.</strong> {a.texto}
                </p>
              ))}
            </li>
          ))}
        </ol>
        {r.opciones.length === 0 && (
          <p className="rounded-xl border border-dashed border-amber-300 bg-white p-4 text-sm">Ningún hilo del catálogo queda como opción en esta combinación.</p>
        )}
      </div>

      {r.descartadas.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold text-quirofano-900">Conviene evitar</h3>
          <ul className="space-y-1.5 text-sm">
            {r.descartadas.map((d) => (
              <li key={d.hilo.id} className="flex gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
                <span aria-hidden="true" className="text-red-700">✕</span>
                <span>
                  <Link to={`/hilos?hilo=${d.hilo.id}`} className="font-medium text-slate-900 underline decoration-slate-300">{d.hilo.nombre}</Link>
                  {d.regla && <span className="ml-1 text-xs text-acero">({d.regla.titulo.toLowerCase()})</span>}: {d.motivo}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(conRetiro || s.notas.length > 0) && (
        <div className="space-y-2 rounded-2xl border border-quirofano-100 bg-white p-4 text-sm">
          {conRetiro && (
            <p><strong className="text-quirofano-900">Retiro de los puntos:</strong> {s.retiro}</p>
          )}
          {s.notas.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-slate-700">{s.notas.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-quirofano-800">Fuentes</h3>
        <div className="mt-1"><ListaFuentes ids={r.fuentes} /></div>
      </div>
    </section>
  )
}
