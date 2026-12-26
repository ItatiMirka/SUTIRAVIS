import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { FichaTecnica } from '../content/schema'
import { animacion as obtenerAnimacion } from '../nudos/guiones'
import { camaraQueSigue } from '../nudos/camara'
import { FPS, NOMBRE_CRITICO, pasoEn, type Animacion } from '../nudos/motor'
import SuturaEscena, { type OpcionesVista, type Reloj } from './SuturaEscena'

export type NombreCamara = 'sigue' | 'cirujano' | 'lateral' | 'arriba' | 'frente'

export const NOMBRE_CAMARA: Record<NombreCamara, string> = {
  sigue: 'Sigue el paso',
  cirujano: 'Como quien sutura',
  lateral: 'De costado',
  arriba: 'Desde arriba',
  frente: 'Desde enfrente',
}

const CAMARAS: NombreCamara[] = ['sigue', 'cirujano', 'lateral', 'arriba']

/** En los nudos a mano: el tubo va de izquierda a derecha y quien opera está del lado +Z. */
function camaraManos(nombre: NombreCamara): { pos: Vector3; mira: Vector3 } {
  const mira = new Vector3(0, 17, 0)
  switch (nombre) {
    case 'sigue':
    case 'cirujano':
      return { pos: new Vector3(0, 61, 37), mira }
    case 'lateral':
      return { pos: new Vector3(-54, 30, 12), mira }
    case 'arriba':
      return { pos: new Vector3(0, 80, 0.01), mira }
    case 'frente':
      return { pos: new Vector3(-16, 40, -46), mira }
  }
}

/** Posición y punto de mira de cada cámara (mm). */
export function camara(nombre: NombreCamara, a: Animacion): { pos: Vector3; mira: Vector3 } {
  if (a.aMano) return camaraManos(nombre)
  const h = a.herida
  const cx = (h.desde + h.hasta) / 2
  const largo = h.hasta - h.desde
  switch (nombre) {
    case 'sigue':
    case 'cirujano':
      // Desde la punta de la herida, en diagonal y por encima: el mango del portaagujas queda detrás de la aguja.
      return { pos: new Vector3(cx + 30 + largo * 0.5, 32 + largo * 0.45, 24 + largo * 0.4), mira: new Vector3(cx, -1, 0) }
    case 'lateral':
      return { pos: new Vector3(cx + 52, 3, 0.01), mira: new Vector3(cx, -2.5, 0) }
    case 'frente':
      return { pos: new Vector3(cx - 30 - largo * 0.5, 32 + largo * 0.45, -24 - largo * 0.4), mira: new Vector3(cx, -1, 0) }
    case 'arriba':
      return { pos: new Vector3(cx, 46 + largo * 1.15, 0.01), mira: new Vector3(cx, 0, 0) }
  }
}

export { FPS }
const VELOCIDADES = [0.25, 0.5, 1, 1.5, 2]

function soportaWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

/** Pedido de cámara; «libre» es la que el usuario movió a mano. */
type PedidoCamara = { nombre: NombreCamara | 'libre'; n: number }

/** Mueve la cámara a una posición predefinida cuando cambia `pedido`; «sigue» la mueve en cada cuadro. */
function Camaras({ pedido, animacion, reloj }: { pedido: PedidoCamara; animacion: Animacion; reloj: React.RefObject<Reloj> }) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const cam = useThree((s) => s.camera)
  useFrame(() => {
    if (pedido.nombre !== 'sigue') return
    const c = camaraQueSigue(animacion, reloj.current.t)
    cam.position.copy(c.pos)
    if (controls) controls.target.copy(c.mira)
    else cam.lookAt(c.mira)
  })
  useEffect(() => {
    if (pedido.nombre === 'libre' || pedido.nombre === 'sigue') return
    const c = camara(pedido.nombre, animacion)
    cam.position.copy(c.pos)
    if (controls) {
      controls.target.copy(c.mira)
      controls.update()
    } else {
      cam.lookAt(c.mira)
    }
  }, [pedido, controls, cam, animacion])
  return null
}

/**
 * Luces y reflejos. Va memorizado: el entorno se vuelve a calcular cada vez que
 * el componente se dibuja, y el reproductor se redibuja varias veces por segundo.
 */
export const Luces = memo(function Luces() {
  return (
    <>
      <color attach="background" args={['#eef3f1']} />
      <hemisphereLight args={['#ffffff', '#8d7a72', 0.42]} />
      <directionalLight
        position={[-14, 46, 26]}
        intensity={1.55}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={5}
        shadow-camera-far={120}
        shadow-normalBias={0.12}
        shadow-radius={3}
      />
      <directionalLight position={[40, 22, -18]} intensity={0.35} />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={1.5} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, 4]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[-8, 2, -4]} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[8, 2, -4]} scale={[6, 6, 1]} />
      </Environment>
    </>
  )
})

function mmss(t: number) {
  const s = Math.max(0, t)
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
}

interface Props {
  ficha: FichaTecnica
  /** Segundo en que empieza (por ejemplo, desde la revisión cuadro a cuadro). */
  tInicial?: number
  camaraInicial?: NombreCamara
}

/**
 * Reproductor de una técnica: la animación 3D con controles de reproducción,
 * pasos, velocidad, avance cuadro a cuadro, cámaras y marcas de medida.
 */
export default function ReproductorNudo({ ficha, tInicial = 0, camaraInicial = 'sigue' }: Props) {
  const a: Animacion = useMemo(() => obtenerAnimacion(ficha.id), [ficha.id])
  const webgl = useMemo(() => soportaWebGL(), [])
  const t0 = Math.min(tInicial, a.duracion)
  const reloj = useRef<Reloj>({ t: t0, reproduciendo: false, velocidad: 1 })
  const [t, setT] = useState(t0)
  const [reproduciendo, setReproduciendo] = useState(false)
  const [velocidad, setVelocidad] = useState(1)
  const [vista, setVista] = useState<OpcionesVista>({ transparente: false, corte: true, marcas: true })
  const [pedidoCamara, setPedidoCamara] = useState<PedidoCamara>({ nombre: camaraInicial, n: 0 })

  const textos = useMemo(() => new Map(ficha.pasos.map((p) => [p.id, p])), [ficha.pasos])
  const iPaso = pasoEn(a, t)
  const paso = a.pasos[iPaso]
  const texto = textos.get(paso.id)

  const alTiempo = useCallback((nuevo: number) => {
    setT(nuevo)
    if (!reloj.current.reproduciendo) setReproduciendo(false)
  }, [])

  const ir = (nuevo: number, seguir = false) => {
    reloj.current.t = Math.min(Math.max(0, nuevo), a.duracion)
    reloj.current.reproduciendo = seguir
    setReproduciendo(seguir)
    setT(reloj.current.t)
  }
  const alternar = () => {
    const r = reloj.current
    if (r.t >= a.duracion - 1e-3) r.t = 0
    r.reproduciendo = !r.reproduciendo
    setReproduciendo(r.reproduciendo)
  }
  const cuadro = (n: number) => ir(Math.round(reloj.current.t * FPS + n) / FPS)
  const irPaso = (i: number) => ir(a.pasos[Math.min(Math.max(0, i), a.pasos.length - 1)].inicio + 1e-3, reloj.current.reproduciendo)
  const cambiarVelocidad = (v: number) => {
    reloj.current.velocidad = v
    setVelocidad(v)
  }

  const teclas = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return
    if (e.key === ' ') {
      e.preventDefault()
      alternar()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      if (e.shiftKey) irPaso(iPaso + 1)
      else cuadro(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (e.shiftKey) irPaso(iPaso - 1)
      else cuadro(-1)
    }
  }

  const criticosAqui = a.criticos.filter((c) => c.paso === paso.id)
  const c0 = camara(camaraInicial, a)

  return (
    <div className="space-y-3" onKeyDown={teclas}>
      <div className="relative h-[48vh] min-h-[300px] overflow-hidden rounded-2xl border border-quirofano-100 bg-[#eef3f1]">
        {webgl ? (
          <Canvas
            aria-label={`Animación 3D: ${ficha.nombre}`}
            role="img"
            dpr={[1, 2]}
            shadows
            camera={{ position: c0.pos.toArray(), fov: 35, near: 0.5, far: 2000 }}
            gl={{ antialias: true }}
          >
            <Luces />
            <SuturaEscena animacion={a} reloj={reloj} vista={vista} onTiempo={alTiempo} />
            <OrbitControls
              makeDefault
              enableDamping
              target={c0.mira.toArray()}
              minDistance={8}
              maxDistance={260}
              // Al girar a mano, la cámara deja de seguir el paso.
              onStart={() => setPedidoCamara((p) => (p.nombre === 'sigue' ? { nombre: 'libre', n: p.n + 1 } : p))}
            />
            <Camaras pedido={pedidoCamara} animacion={a} reloj={reloj} />
          </Canvas>
        ) : (
          <p className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-700">
            Este dispositivo no puede mostrar el 3D. Puedes seguir la técnica con el texto de cada paso, aquí abajo.
          </p>
        )}
        <div className="pointer-events-none absolute top-2 left-2 rounded-lg bg-white/90 px-2.5 py-1 text-xs text-quirofano-900 shadow-sm">
          Paso {iPaso + 1} de {a.pasos.length}
        </div>
        <div className="pointer-events-none absolute right-2 bottom-2 rounded-lg bg-white/80 px-2 py-0.5 text-[11px] text-acero">
          Arrastra para girar · pellizca o rueda para acercar
        </div>
      </div>

      {/* Línea de tiempo con los pasos y los puntos críticos. */}
      <div className="space-y-2 rounded-2xl border border-quirofano-100 bg-white px-4 py-3">
        <div className="relative pt-3">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-3">
            {a.pasos.slice(1).map((p) => (
              <span key={p.id} className="absolute top-1 h-2 w-px bg-quirofano-400" style={{ left: `${(p.inicio / a.duracion) * 100}%` }} />
            ))}
            {a.criticos.map((c, i) => (
              <span
                key={i}
                title={`${NOMBRE_CRITICO[c.tipo]} (${mmss(c.t)})`}
                className="absolute top-0.5 h-2 w-2 -translate-x-1/2 rounded-full bg-rose-600"
                style={{ left: `${(c.t / a.duracion) * 100}%` }}
              />
            ))}
          </div>
          <input
            type="range"
            aria-label="Tiempo de la animación"
            min={0}
            max={a.duracion}
            step={1 / FPS}
            value={t}
            onChange={(e) => ir(Number(e.target.value))}
            className="w-full accent-quirofano-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => irPaso(iPaso - 1)} className="rounded-lg px-2.5 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50" title="Paso anterior (Mayús + ←)">
            ⏮ Paso
          </button>
          <button type="button" onClick={() => cuadro(-1)} className="rounded-lg px-2.5 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50" title="Cuadro anterior (←)">
            −1 cuadro
          </button>
          <button
            type="button"
            onClick={alternar}
            className="min-w-24 rounded-lg bg-quirofano-900 px-3 py-1.5 font-semibold text-white hover:bg-quirofano-800"
            title="Reproducir o pausar (espacio)"
          >
            {reproduciendo ? '❚❚ Pausa' : '▶ Reproducir'}
          </button>
          <button type="button" onClick={() => cuadro(1)} className="rounded-lg px-2.5 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50" title="Cuadro siguiente (→)">
            +1 cuadro
          </button>
          <button type="button" onClick={() => irPaso(iPaso + 1)} className="rounded-lg px-2.5 py-1.5 ring-1 ring-quirofano-200 hover:bg-quirofano-50" title="Paso siguiente (Mayús + →)">
            Paso ⏭
          </button>
          <span className="ml-1 font-mono text-xs text-acero tabular-nums">
            {mmss(t)} / {mmss(a.duracion)} · cuadro {Math.round(t * FPS)}
          </span>
          <label className="ml-auto flex items-center gap-1.5 text-acero">
            Velocidad
            <select value={velocidad} onChange={(e) => cambiarVelocidad(Number(e.target.value))} className="rounded-md border border-quirofano-200 bg-white px-1.5 py-1 text-quirofano-900">
              {VELOCIDADES.map((v) => (
                <option key={v} value={v}>
                  {String(v).replace('.', ',')}×
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-quirofano-50 pt-2 text-sm">
          <span className="text-acero">Cámara:</span>
          {(a.aMano ? [...CAMARAS, 'frente' as const] : CAMARAS).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setPedidoCamara((p) => ({ nombre: c, n: p.n + 1 }))}
              className={`rounded-full px-3 py-1 text-xs ring-1 ${pedidoCamara.nombre === c ? 'bg-quirofano-600 text-white ring-quirofano-600' : 'ring-quirofano-200 hover:bg-quirofano-50'}`}
            >
              {NOMBRE_CAMARA[c]}
            </button>
          ))}
          {!a.aMano && (
            <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={vista.corte} onChange={(e) => setVista((v) => ({ ...v, corte: e.target.checked }))} />
              Corte del tejido
            </label>
          )}
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            <input type="checkbox" checked={vista.transparente} onChange={(e) => setVista((v) => ({ ...v, transparente: e.target.checked }))} />
            {a.aMano ? 'Guantes transparentes' : 'Tejido transparente'}
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            <input type="checkbox" checked={vista.marcas} onChange={(e) => setVista((v) => ({ ...v, marcas: e.target.checked }))} />
            {a.aMano ? 'Rótulos' : 'Medidas'}
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-quirofano-100 bg-white px-4 py-3" aria-live="polite">
        <p className="text-xs font-semibold tracking-wide text-quirofano-600 uppercase">
          Paso {iPaso + 1}: {texto?.titulo ?? paso.id}
        </p>
        <p className="mt-1 text-sm text-slate-700">{texto?.texto}</p>
        {criticosAqui.length > 0 && (
          <ul className="mt-2 space-y-1">
            {criticosAqui.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700">{NOMBRE_CRITICO[c.tipo]}</span>
                <span className="text-slate-600">{c.texto}</span>
                <button type="button" onClick={() => ir(c.t)} className="text-quirofano-600 underline">
                  ver el cuadro {Math.round(c.t * FPS)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ol className="grid gap-1 sm:grid-cols-2">
        {a.pasos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => irPaso(i)}
              aria-current={i === iPaso ? 'step' : undefined}
              className={`flex w-full items-baseline gap-2 rounded-lg px-3 py-1.5 text-left text-sm ${i === iPaso ? 'bg-quirofano-900 text-white' : 'bg-white text-slate-700 ring-1 ring-quirofano-100 hover:bg-quirofano-50'}`}
            >
              <span className="font-mono text-xs opacity-70">{i + 1}</span>
              <span>{textos.get(p.id)?.titulo ?? p.id}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
