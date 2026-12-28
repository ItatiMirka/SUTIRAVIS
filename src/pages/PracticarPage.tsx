import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router'
import { porTipo, practicables } from '../content'
import { NOMBRE_TIPO_TECNICA, type FichaTecnica } from '../content/schema'
import { usePantallaEncendida, useCamara } from '../practica/camara'
import type { Practica } from '../practica/datos'
import { PanelGuia, SenalSobreVideo } from '../practica/Guia'
import { guiaDe } from '../practica/guiaDosManos'
import { useGuiaViva } from '../practica/guiaViva'
import { MAX_SEGUNDOS, mmss, puedeGrabar, useGrabadora, type Grabacion } from '../practica/grabadora'
import { TEXTO_ENCUADRE, useEncuadre } from '../practica/manos'
import RevisionVideo, { type VideoPractica } from '../practica/RevisionVideo'
import { useVoz } from '../practica/voz'
import { nuevoId, registrarPractica } from '../progreso/almacen'
import { CabeceraNudos } from './NudosPage'

const ReproductorPaso = lazy(() => import('../three/ReproductorPaso'))
const SIN_GUIA = () => () => undefined
const VELOCIDADES = [0.25, 0.5, 1]
const boton = 'rounded-lg px-3 py-2 text-sm ring-1 ring-quirofano-200 hover:bg-quirofano-50 disabled:opacity-40'

function Espejo({ ficha, onVideo }: { ficha: FichaTecnica; onVideo: (v: VideoPractica) => void }) {
  const camara = useCamara()
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [comoEspejo, setComoEspejo] = useState(true)
  const [verEncuadre, setVerEncuadre] = useState(false)
  const [pasoElegido, setPasoElegido] = useState(0)
  const [reproduciendo, setReproduciendo] = useState(true)
  const [velocidad, setVelocidad] = useState(0.5)
  const [zurda, setZurda] = useState(false)
  const activa = camara.estado === 'activa'
  const hitos = useMemo(() => guiaDe(ficha.id, zurda), [ficha.id, zurda])
  const [conGuia, setConGuia] = useState(false)
  const guiaViva = useGuiaViva(video, conGuia && activa ? hitos : null, zurda)
  const suscribir = guiaViva?.suscribir ?? SIN_GUIA
  const guiaFallo = useSyncExternalStore(suscribir, () => guiaViva?.fase === 'error')
  const guia = guiaFallo ? null : guiaViva
  const hito = useSyncExternalStore(suscribir, () => guiaViva?.estado.i ?? 0)
  // Con la guía, el paso lo lleva la cámara: la animación muestra el momento que se está pidiendo.
  const momento = guia?.hitos[hito] ?? null
  const iPaso = momento ? ficha.pasos.findIndex((p) => p.id === momento.paso) : pasoElegido
  const voz = useVoz()
  const [hablar, setHablar] = useState(false)
  const encuadre = useEncuadre(video, verEncuadre && activa && !conGuia)
  usePantallaEncendida(activa)
  const visores = useRef<HTMLDivElement>(null)

  // En el celular, al encender la cámara quedan a la vista la animación, la cámara y los botones.
  useEffect(() => {
    if (activa) visores.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [activa])

  const alGrabar = useCallback(
    (g: Grabacion) => {
      const ext = g.video.type.includes('mp4') ? 'mp4' : 'webm'
      onVideo({
        id: nuevoId(),
        url: URL.createObjectURL(g.video),
        descarga: `suturavis-${ficha.id}-${g.inicio.toISOString().slice(0, 10)}.${ext}`,
        inicio: g.inicio,
        duracionS: g.duracionS,
        marcas: g.marcas,
      })
    },
    [ficha.id, onVideo],
  )
  const grabadora = useGrabadora(alGrabar)

  useEffect(() => {
    if (!video) return
    video.srcObject = camara.stream
    if (camara.stream) void video.play().catch(() => undefined)
  }, [video, camara.stream])

  const irPaso = (i: number) => {
    if (i < 0 || i >= ficha.pasos.length) return
    setPasoElegido(i)
    setReproduciendo(true)
    grabadora.marcar(ficha.pasos[i].id)
  }

  const { marcar } = grabadora
  const pasoGuia = momento?.paso
  useEffect(() => {
    if (pasoGuia) marcar(pasoGuia)
  }, [pasoGuia, marcar])

  // Las flechas funcionan sin tocar la pantalla, también con un pedal pasapáginas.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, video')) return
      const adelante = e.key === 'ArrowRight' || e.key === 'PageDown'
      if (!adelante && e.key !== 'ArrowLeft' && e.key !== 'PageUp') return
      if (guia && adelante) guia.seguir()
      else if (guia) guia.volver()
      else irPaso(iPaso + (adelante ? 1 : -1))
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  const paso = ficha.pasos[iPaso]
  const idCamara = camara.stream?.getVideoTracks()[0]?.getSettings().deviceId

  return (
    <div className="space-y-3">
      <div ref={visores} className="grid scroll-mt-28 gap-2 md:grid-cols-2 md:gap-3">
        <div className="relative h-[27vh] min-h-[170px] overflow-hidden rounded-2xl border border-quirofano-100 bg-[#eef3f1] md:h-[52vh]">
          <Suspense fallback={<p className="flex h-full items-center justify-center text-sm text-acero">Cargando 3D…</p>}>
            <ReproductorPaso key={ficha.id} tecnica={ficha.id} nombre={ficha.nombre} iPaso={iPaso} velocidad={velocidad} reproduciendo={reproduciendo || guia !== null} invertida={zurda} tramo={momento?.tramo} />
          </Suspense>
        </div>
        <div className="relative h-[27vh] min-h-[170px] overflow-hidden rounded-2xl bg-slate-900 md:h-[52vh]">
          {activa ? (
            <>
              <video ref={setVideo} muted playsInline autoPlay aria-label="Tu cámara" className={`h-full w-full object-contain ${comoEspejo ? '-scale-x-100' : ''}`} />
              {guia && <SenalSobreVideo guia={guia} zurda={zurda} espejo={comoEspejo} />}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white">
              {camara.error && <p role="alert" className="max-w-sm">{camara.error}</p>}
              {hitos && camara.estado !== 'pidiendo' && (
                <button type="button" onClick={() => { setConGuia(true); void camara.encender() }} className="rounded-full bg-white px-5 py-2.5 font-medium text-quirofano-900 hover:bg-quirofano-100">
                  Practicar con guía
                </button>
              )}
              <button
                type="button"
                disabled={camara.estado === 'pidiendo'}
                onClick={() => { setConGuia(false); void camara.encender() }}
                className={hitos && camara.estado !== 'pidiendo' ? 'underline underline-offset-4' : 'rounded-full bg-white px-5 py-2.5 font-medium text-quirofano-900 hover:bg-quirofano-100 disabled:opacity-60'}
              >
                {camara.estado === 'pidiendo' ? 'Esperando el permiso…' : hitos ? 'Solo encender la cámara' : camara.error ? 'Volver a intentar' : 'Encender la cámara'}
              </button>
              <p className="max-w-sm text-xs text-slate-300">La imagen se queda en tu dispositivo: no se envía ni se guarda en internet.</p>
            </div>
          )}
          {grabadora.grabando && (
            <p className="absolute top-2 left-2 rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">● Grabando {mmss(grabadora.segundos)}</p>
          )}
          {encuadre && (
            <p role="status" className={`absolute right-2 bottom-2 rounded-lg px-2.5 py-1 text-xs font-medium ${encuadre === 'bien' ? 'bg-quirofano-100 text-quirofano-900' : 'bg-amber-100 text-amber-900'}`}>
              {TEXTO_ENCUADRE[encuadre]}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-quirofano-100 bg-white p-4">
        {guiaFallo && <p role="alert" className="text-sm text-rose-700">No se pudo cargar el reconocimiento de manos en este dispositivo. Puedes practicar igual, sin la guía.</p>}
        {guia ? <PanelGuia guia={guia} ficha={ficha} voz={hablar ? voz : null} /> : <p aria-live="polite" className="font-semibold text-quirofano-900">{iPaso + 1} de {ficha.pasos.length}: {paso.titulo}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {!guia && (
            <>
              <button type="button" className={boton} disabled={iPaso === 0} onClick={() => irPaso(iPaso - 1)}>Paso anterior</button>
              <button type="button" className={boton} onClick={() => setReproduciendo((r) => !r)}>{reproduciendo ? 'Pausar' : 'Reproducir'}</button>
              <button type="button" className="rounded-lg bg-quirofano-600 px-4 py-2 text-sm font-semibold text-white hover:bg-quirofano-800 disabled:opacity-40" disabled={iPaso === ficha.pasos.length - 1} onClick={() => irPaso(iPaso + 1)}>Paso siguiente</button>
            </>
          )}
          {activa && puedeGrabar() && (
            <button
              type="button"
              onClick={() => (grabadora.grabando ? grabadora.parar() : camara.stream && grabadora.empezar(camara.stream, paso.id))}
              className="ml-auto rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
            >
              {grabadora.grabando ? 'Detener y evaluar' : 'Grabar mi práctica'}
            </button>
          )}
        </div>
        {!guia && <p className="text-sm text-slate-700">{paso.texto}</p>}
        {grabadora.error && <p role="alert" className="text-sm text-rose-700">{grabadora.error}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-quirofano-50 pt-3 text-xs text-slate-700">
          <label className="flex items-center gap-1.5">
            Velocidad
            <select value={velocidad} onChange={(e) => setVelocidad(Number(e.target.value))} className="rounded-md border border-quirofano-200 bg-white px-1.5 py-1">
              {VELOCIDADES.map((v) => <option key={v} value={v}>{String(v).replace('.', ',')}×</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={zurda} onChange={(e) => setZurda(e.target.checked)} />
            Suturo con la izquierda
          </label>
          {activa && (
            <>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={comoEspejo} onChange={(e) => setComoEspejo(e.target.checked)} />
                Ver mi cámara como espejo
              </label>
              {hitos && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={conGuia} onChange={(e) => setConGuia(e.target.checked)} />
                  Guiarme con la cámara
                </label>
              )}
              {conGuia && voz && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={hablar} onChange={(e) => setHablar(e.target.checked)} />
                  Decir las indicaciones en voz alta
                </label>
              )}
              {!conGuia && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={verEncuadre} onChange={(e) => setVerEncuadre(e.target.checked)} />
                  Avisar si las manos se salen (descarga unos 20 MB; con guantes puede fallar)
                </label>
              )}
              {camara.camaras.length > 1 && !grabadora.grabando && (
                <label className="flex items-center gap-1.5">
                  Cámara
                  <select value={idCamara} onChange={(e) => void camara.encender(e.target.value)} className="max-w-44 rounded-md border border-quirofano-200 bg-white px-1.5 py-1">
                    {camara.camaras.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Cámara ${i + 1}`}</option>)}
                  </select>
                </label>
              )}
              {!grabadora.grabando && <button type="button" onClick={camara.apagar} className="text-quirofano-600 underline">Apagar la cámara</button>}
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 text-sm text-slate-700 md:grid-cols-2">
        <div>
          <h2 className="font-semibold text-quirofano-900">Cómo acomodarte</h2>
          {hitos && (
            <p className="mt-1">
              Para la guía, pon la cámara frente a ti, un poco más alta que tus manos y apuntando hacia ellas, con buena luz y sin nadie más en la imagen. La guía mira tus manos, no el hilo: orienta, pero no pone nota. Con guantes puede fallar.
            </p>
          )}
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Apoya el celular o la laptop frente a ti, con la cámara apuntando hacia la piel de práctica.</li>
            <li>Cada paso se repite solo. Avanza cuando lo tengas; con teclado sirven las flechas.</li>
            <li>Al avanzar de paso mientras grabas, queda marcado en el video para encontrarlo después.</li>
            <li>La grabación se corta a los {MAX_SEGUNDOS / 60} minutos.</li>
          </ul>
        </div>
        <div>
          <h2 className="font-semibold text-quirofano-900">¿Ya tienes un video?</h2>
          <p className="mt-1">También puedes grabarte con la cámara del celular y evaluarlo aquí. No se sube a internet.</p>
          <label className="mt-2 inline-block cursor-pointer rounded-lg px-3 py-2 ring-1 ring-quirofano-200 has-focus-visible:outline-2 has-focus-visible:outline-quirofano-600 hover:bg-quirofano-50">
            Abrir un video
            <input
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onVideo({ id: nuevoId(), url: URL.createObjectURL(f), descarga: null, inicio: new Date(f.lastModified), duracionS: null, marcas: [] })
              }}
            />
          </label>
        </div>
      </div>
    </div>
  )
}

const GRUPOS = porTipo(practicables)

export default function PracticarPage() {
  const [q, setQ] = useSearchParams()
  const ficha = practicables.find((t) => t.id === q.get('tecnica')) ?? practicables.find((t) => t.id === 'punto-simple') ?? practicables[0]
  const [video, setVideo] = useState<VideoPractica | null>(null)
  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url)
  }, [video])

  const terminar = useCallback((p: Practica) => video && registrarPractica(p, video.id), [video])

  return (
    <div className="space-y-6">
      <CabeceraNudos titulo="Practicar con cámara">
        <p>La animación en 3D al lado de tu cámara, paso a paso. Grábate y después evalúate con una lista de criterios.</p>
      </CabeceraNudos>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-quirofano-800">Técnica</span>
        <select value={ficha.id} disabled={video !== null} onChange={(e) => setQ({ tecnica: e.target.value })} className="rounded-lg border border-quirofano-200 bg-white px-3 py-2 disabled:opacity-60">
          {GRUPOS.map((g) => (
            <optgroup key={g.tipo} label={NOMBRE_TIPO_TECNICA[g.tipo]}>
              {g.items.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {video ? (
        <RevisionVideo key={video.url} ficha={ficha} video={video} onDescartar={() => setVideo(null)} onTerminar={terminar} />
      ) : (
        <Espejo key={ficha.id} ficha={ficha} onVideo={setVideo} />
      )}
    </div>
  )
}
