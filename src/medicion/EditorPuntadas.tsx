import { useEffect, useRef, useState } from 'react'
import { PPM, type Imagen } from './detectar'
import { distancia, type Punto } from './geometria'
import { TARJETA } from './marcador'
import { ordenar, respectoHerida, type Puntada } from './medidas'

const { ancho: W, alto: H } = TARJETA.ventana
/** A esta distancia (mm) el dedo toma el punto más cercano. */
const ALCANCE_DEDO = 4
const LUPA = { lado: 120, mm: 9 }

export type Seleccion = { tipo: 'herida'; i: number } | { tipo: 'puntada'; i: number; lado: 'a' | 'b' }

interface Props {
  vista: Imagen
  herida: Punto[]
  puntadas: Puntada[]
  /** Qué se puede mover: primero la herida, después las puntadas. */
  modo: 'herida' | 'puntadas' | 'fijo'
  onHerida: (h: Punto[]) => void
  onPuntadas: (p: Puntada[]) => void
}

const acotar = (p: Punto): Punto => ({ x: Math.min(W, Math.max(0, p.x)), y: Math.min(H, Math.max(0, p.y)) })

/** La foto enderezada, con la línea de la herida y las puntadas para corregirlas a mano. */
export default function EditorPuntadas({ vista, herida, puntadas, modo, onHerida, onPuntadas }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const lupa = useRef<HTMLCanvasElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [sel, setSel] = useState<Seleccion | null>(null)
  const [arrastre, setArrastre] = useState<Punto | null>(null)

  useEffect(() => {
    const c = lienzo.current
    if (!c) return
    c.width = vista.width
    c.height = vista.height
    const ctx = c.getContext('2d')!
    const datos = ctx.createImageData(vista.width, vista.height)
    datos.data.set(vista.data)
    ctx.putImageData(datos, 0, 0)
  }, [vista])

  const seleccion = sel && (sel.tipo === 'herida' ? modo === 'herida' && sel.i < herida.length : modo === 'puntadas' && sel.i < puntadas.length) ? sel : null
  const puntoDe = (s: Seleccion): Punto => (s.tipo === 'herida' ? herida[s.i] : puntadas[s.i][s.lado])
  const mover = (s: Seleccion, p: Punto) => {
    const q = acotar(p)
    if (s.tipo === 'herida') onHerida(herida.map((h, i) => (i === s.i ? q : h)))
    else onPuntadas(puntadas.map((x, i) => (i === s.i ? { ...x, [s.lado]: q } : x)))
  }
  const enMm = (e: React.PointerEvent): Punto => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }

  const bajar = (e: React.PointerEvent) => {
    if (modo === 'fijo') return
    const p = enMm(e)
    const todos: Seleccion[] =
      modo === 'herida'
        ? herida.map((_, i) => ({ tipo: 'herida', i }))
        : puntadas.flatMap((_, i) => [{ tipo: 'puntada', i, lado: 'a' } as const, { tipo: 'puntada', i, lado: 'b' } as const])
    const cerca = todos.map((s) => ({ s, d: distancia(puntoDe(s), p) })).sort((x, y) => x.d - y.d)[0]
    if (!cerca || cerca.d > ALCANCE_DEDO) {
      setSel(null)
      return
    }
    e.preventDefault()
    svg.current!.setPointerCapture(e.pointerId)
    setSel(cerca.s)
    // El punto no salta al dedo: se mueve lo mismo que él, y así no queda tapado.
    const o = puntoDe(cerca.s)
    setArrastre({ x: o.x - p.x, y: o.y - p.y })
  }
  const arrastrar = (e: React.PointerEvent) => {
    if (!arrastre || !seleccion) return
    const p = enMm(e)
    mover(seleccion, { x: p.x + arrastre.x, y: p.y + arrastre.y })
  }

  const punto = seleccion && puntoDe(seleccion)
  useEffect(() => {
    const c = lupa.current
    if (!c || !punto || !lienzo.current) return
    const ctx = c.getContext('2d')!
    const l = LUPA.mm * PPM
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(lienzo.current, punto.x * PPM - l / 2, punto.y * PPM - l / 2, l, l, 0, 0, c.width, c.height)
    ctx.strokeStyle = '#e11d48'
    ctx.lineWidth = 2
    const m = c.width / 2
    ctx.beginPath()
    ctx.moveTo(m, m - 26)
    ctx.lineTo(m, m - 6)
    ctx.moveTo(m, m + 6)
    ctx.lineTo(m, m + 26)
    ctx.moveTo(m - 26, m)
    ctx.lineTo(m - 6, m)
    ctx.moveTo(m + 6, m)
    ctx.lineTo(m + 26, m)
    ctx.stroke()
  }, [punto, vista])

  const correr = (dx: number, dy: number) => {
    if (seleccion && punto) mover(seleccion, { x: punto.x + dx, y: punto.y + dy })
  }
  const teclas = (e: React.KeyboardEvent) => {
    const k = e.shiftKey ? 1 : 0.1
    const d = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key]
    if (!d || !seleccion) return
    e.preventDefault()
    correr(d[0], d[1])
  }

  const orden = ordenar(herida, puntadas)
  const numeradas = orden.map((p, n) => ({ p, n: n + 1 }))

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-2xl bg-slate-200 select-none" style={{ aspectRatio: `${W} / ${H}` }}>
        <canvas ref={lienzo} className="absolute inset-0 h-full w-full" />
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          tabIndex={modo === 'fijo' ? undefined : 0}
          role="group"
          aria-label="Foto de la sutura con los puntos marcados"
          className={`absolute inset-0 h-full w-full ${modo === 'fijo' ? '' : 'cursor-crosshair touch-none'}`}
          onPointerDown={bajar}
          onPointerMove={arrastrar}
          onPointerUp={() => setArrastre(null)}
          onPointerCancel={() => setArrastre(null)}
          onKeyDown={teclas}
        >
          <polyline points={herida.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#ffffff" strokeWidth={0.7} opacity={0.8} />
          <polyline points={herida.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#0f766e" strokeWidth={0.35} />
          {modo === 'herida' &&
            herida.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={1.3} fill="#0f766e" fillOpacity={0.25} stroke={seleccion?.tipo === 'herida' && seleccion.i === i ? '#e11d48' : '#0f766e'} strokeWidth={0.4} />
            ))}
          {numeradas.map(({ p, n }) => {
            const e = respectoHerida(herida, p.a)
            // El número va afuera de la entrada, alejado de la herida.
            const nx = p.a.x + (p.a.x - p.b.x) * 0.22
            const ny = p.a.y + (p.a.y - p.b.y) * 0.22
            return (
              <g key={n} data-puntada={n} opacity={modo === 'herida' ? 0.4 : 1}>
                <line x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke="#ffffff" strokeWidth={0.5} opacity={0.7} />
                <line x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke="#e11d48" strokeWidth={0.22} />
                {[p.a, p.b].map((q, k) => (
                  <circle key={k} cx={q.x} cy={q.y} r={0.95} fill="#ffffff" fillOpacity={0.15} stroke={e.d > 0 ? '#e11d48' : '#64748b'} strokeWidth={0.3} />
                ))}
                <text x={nx} y={ny} fontSize={2.8} fontWeight={700} textAnchor="middle" dominantBaseline="middle" fill="#881337" stroke="#ffffff" strokeWidth={0.7} paintOrder="stroke">{n}</text>
              </g>
            )
          })}
          {punto && modo !== 'fijo' && <circle cx={punto.x} cy={punto.y} r={1.6} fill="none" stroke="#facc15" strokeWidth={0.45} />}
        </svg>
        {punto && modo !== 'fijo' && (
          <canvas
            ref={lupa}
            width={LUPA.lado * 2}
            height={LUPA.lado * 2}
            aria-hidden="true"
            className={`pointer-events-none absolute h-24 w-24 rounded-xl border-2 border-white shadow-lg sm:h-[120px] sm:w-[120px] ${punto.x > W / 2 ? 'left-2' : 'right-2'} ${punto.y > H / 2 ? 'top-2' : 'bottom-2'}`}
          />
        )}
      </div>
      {modo !== 'fijo' && (
        <div className="flex min-h-10 flex-wrap items-center gap-2 text-sm">
          {seleccion ? (
            <>
              <span className="text-acero">Ajuste fino (0,1 mm):</span>
              {([['←', -0.1, 0, 'izquierda'], ['→', 0.1, 0, 'derecha'], ['↑', 0, -0.1, 'arriba'], ['↓', 0, 0.1, 'abajo']] as const).map(([t, dx, dy, n]) => (
                <button key={t} type="button" aria-label={`Mover el punto hacia ${n}`} onClick={() => correr(dx, dy)} className="h-9 w-9 rounded-lg ring-1 ring-quirofano-200 hover:bg-quirofano-50">{t}</button>
              ))}
              {seleccion.tipo === 'puntada' && (
                <button type="button" onClick={() => { onPuntadas(puntadas.filter((_, i) => i !== seleccion.i)); setSel(null) }} className="rounded-lg px-3 py-1.5 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">
                  Borrar esta puntada
                </button>
              )}
              {seleccion.tipo === 'herida' && herida.length > 2 && seleccion.i > 0 && seleccion.i < herida.length - 1 && (
                <button type="button" onClick={() => { onHerida(herida.filter((_, i) => i !== seleccion.i)); setSel(null) }} className="rounded-lg px-3 py-1.5 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">
                  Borrar este punto
                </button>
              )}
            </>
          ) : (
            <span className="text-acero">Toca un punto para moverlo. La lupa muestra dónde queda.</span>
          )}
        </div>
      )}
    </div>
  )
}
