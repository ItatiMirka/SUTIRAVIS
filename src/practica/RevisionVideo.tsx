import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import EstadoRevision from '../components/EstadoRevision'
import ListaFuentes from '../components/ListaFuentes'
import { rubrica } from '../content'
import type { FichaTecnica } from '../content/schema'
import { contar, criteriosDe, practicaDeVideo, type Practica, type Respuesta } from './datos'
import { mmss, type MarcaPaso } from './grabadora'

export interface VideoPractica {
  /** Id de la práctica en el historial. */
  id: string
  url: string
  /** Nombre con que se descarga; null si ya era un archivo de la persona. */
  descarga: string | null
  inicio: Date
  duracionS: number | null
  marcas: MarcaPaso[]
}

const OPCIONES: { valor: Respuesta; texto: string; activa: string }[] = [
  { valor: 'si', texto: 'Sí', activa: 'bg-quirofano-600 text-white ring-quirofano-600' },
  { valor: 'no', texto: 'No', activa: 'bg-rose-700 text-white ring-rose-700' },
  { valor: 'no-se-ve', texto: 'No se ve', activa: 'bg-slate-600 text-white ring-slate-600' },
]

interface Props {
  ficha: FichaTecnica
  video: VideoPractica
  onDescartar: () => void
  onTerminar: (p: Practica) => void
}

/** El video de la práctica al lado de la rúbrica: cada criterio salta al momento en que se ve. */
export default function RevisionVideo({ ficha, video, onDescartar, onTerminar }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [respuestas, setRespuestas] = useState<Record<string, Respuesta | undefined>>({})
  const [notas, setNotas] = useState('')
  const [duracion, setDuracion] = useState(video.duracionS)
  const [noAbre, setNoAbre] = useState(false)
  const [terminada, setTerminada] = useState(false)
  const pasos = useMemo(() => ficha.pasos.map((p) => p.id), [ficha])
  const criterios = useMemo(() => criteriosDe(rubrica.criterios, ficha.id, pasos), [ficha, pasos])
  const titulo = (paso: string) => ficha.pasos.find((p) => p.id === paso)?.titulo ?? paso
  const cuenta = contar(criterios.map((c) => respuestas[c.id]))
  const respondidos = criterios.filter((c) => respuestas[c.id]).length
  const porMejorar = criterios.filter((c) => respuestas[c.id] === 'no')
  const fuentes = [...new Set(criterios.flatMap((c) => c.fuentes))]

  // Los WebM recién grabados no traen duración: ir al final obliga al navegador a calcularla.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const alCargar = () => {
      if (v.duration === Infinity) {
        const volver = () => {
          v.removeEventListener('seeked', volver)
          v.currentTime = 0
        }
        v.addEventListener('seeked', volver)
        v.currentTime = 1e7
      } else if (video.duracionS === null && Number.isFinite(v.duration)) {
        setDuracion(v.duration)
      }
    }
    v.addEventListener('loadedmetadata', alCargar)
    return () => v.removeEventListener('loadedmetadata', alCargar)
  }, [video])

  const saltar = (t: number) => {
    const v = ref.current
    if (!v) return
    v.currentTime = t
    void v.play().catch(() => undefined)
    v.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const responder = (id: string, r: Respuesta) => {
    setTerminada(false)
    setRespuestas((v) => ({ ...v, [id]: r }))
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-label="Tu video" className="space-y-3 lg:sticky lg:top-28">
        {noAbre ? (
          <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            No pudimos abrir este video: está dañado o este navegador no reconoce su formato. Prueba con otro, en MP4, o graba aquí mismo.
          </p>
        ) : (
          <video ref={ref} src={video.url} controls playsInline muted onError={() => setNoAbre(true)} className="max-h-[60vh] w-full rounded-2xl bg-slate-900 object-contain" />
        )}
        {video.marcas.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {video.marcas.map((m, i) => (
              <button key={i} type="button" onClick={() => saltar(m.t)} className="rounded-full bg-white px-2.5 py-1 text-xs text-quirofano-800 ring-1 ring-quirofano-200 hover:bg-quirofano-50">
                {mmss(m.t)} {titulo(m.paso)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2 text-sm">
          <button type="button" onClick={() => ref.current && (ref.current.playbackRate = ref.current.playbackRate === 1 ? 0.5 : 1)} className="rounded-lg px-3 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50">
            Cámara lenta sí/no
          </button>
          {video.descarga && (
            <a href={video.url} download={video.descarga} className="rounded-lg px-3 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50">
              Descargar video
            </a>
          )}
          <button type="button" onClick={onDescartar} className="rounded-lg px-3 py-1.5 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">
            Descartar y volver a practicar
          </button>
        </div>
        <p className="text-xs text-acero">El video está solo en este dispositivo. Si cierras la página sin descargarlo, se borra.</p>
      </section>

      <section aria-labelledby="titulo-rubrica" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="titulo-rubrica" className="text-xl font-semibold text-quirofano-900">Autoevaluación</h2>
          <EstadoRevision revision={rubrica.revision} />
        </div>
        <p className="text-sm text-slate-700">Mira tu video y responde con honestidad. Si algo no se ve, márcalo así: no cuenta en contra.</p>
        <ol className="space-y-2">
          {criterios.map((c) => {
            const marca = video.marcas.find((m) => m.paso === c.pasos[ficha.id])
            return (
              <li key={c.id}>
                <fieldset className="rounded-xl border border-quirofano-100 bg-white p-3">
                  <legend className="sr-only">{c.nombre}</legend>
                  <p className="text-sm font-medium text-slate-800">{c.nombre}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{c.ayuda}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {OPCIONES.map((o) => (
                      <label
                        key={o.valor}
                        className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-quirofano-600 ${respuestas[c.id] === o.valor ? o.activa : 'ring-quirofano-200 hover:bg-quirofano-50'}`}
                      >
                        <input type="radio" name={c.id} className="sr-only" checked={respuestas[c.id] === o.valor} onChange={() => responder(c.id, o.valor)} />
                        {o.texto}
                      </label>
                    ))}
                    {marca && (
                      <button type="button" onClick={() => saltar(marca.t)} className="ml-auto text-xs text-quirofano-600 underline">
                        Ver en mi video ({mmss(marca.t)})
                      </button>
                    )}
                  </div>
                </fieldset>
              </li>
            )
          })}
        </ol>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-quirofano-900">Notas para la próxima vez (opcional)</span>
          <textarea value={notas} onChange={(e) => { setNotas(e.target.value); setTerminada(false) }} rows={3} maxLength={1000} className="w-full rounded-xl border border-quirofano-200 bg-white p-3" />
        </label>
        <button
          type="button"
          disabled={cuenta.evaluados === 0 || terminada}
          onClick={() => {
            setTerminada(true)
            onTerminar(practicaDeVideo({ tecnica: ficha.id, inicio: video.inicio, duracionS: duracion, criterios, respuestas, notas }))
          }}
          className="rounded-full bg-quirofano-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-quirofano-800 disabled:opacity-50"
        >
          Terminar la autoevaluación
        </button>
        {respondidos < criterios.length && !terminada && (
          <p className="text-xs text-acero">Respondiste {respondidos} de {criterios.length}.</p>
        )}
        {terminada && (
          <div role="status" className="space-y-2 rounded-2xl bg-quirofano-50 p-4">
            <p className="font-semibold text-quirofano-900">
              Lograste {cuenta.logrados} de {cuenta.evaluados} criterios que se pudieron ver.
            </p>
            <p className="text-sm text-slate-700">El resumen, sin el video, quedó en <Link to="/progreso" className="text-quirofano-600 underline">Mi progreso</Link>.</p>
            {porMejorar.length > 0 && (
              <div className="text-sm text-slate-700">
                <p>Para repasar en la animación:</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {porMejorar.map((c) => (
                    <li key={c.id}>{titulo(c.pasos[ficha.id])}: {c.ayuda}</li>
                  ))}
                </ul>
                <Link to={`/nudos-y-suturas?tecnica=${ficha.id}`} className="mt-2 inline-block text-quirofano-600 underline">
                  Abrir la animación completa
                </Link>
              </div>
            )}
          </div>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-quirofano-800">De dónde salen estos criterios</summary>
          <p className="my-2 text-xs text-slate-600">
            De dos listas de cotejo publicadas para evaluar suturas en video y de las fichas de cada técnica. Uspal y cols. concluyen
            que ese tipo de herramienta sirve para dar devoluciones, no para calificar: por eso aquí no hay nota.
          </p>
          <ListaFuentes ids={fuentes} />
        </details>
      </section>
    </div>
  )
}
