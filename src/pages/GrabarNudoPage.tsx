import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { tecnicas } from '../content'
import type { FichaTecnica } from '../content/schema'
import { animacion as obtenerAnimacion } from '../nudos/guiones'
import { camaraQueSigue } from '../nudos/camara'
import { evaluar, pasoEn, type Animacion } from '../nudos/motor'
import { camara, Luces } from '../three/ReproductorNudo'
import SuturaEscena, { type Reloj } from '../three/SuturaEscena'

declare global {
  interface Window {
    /** Lo usa scripts/grabar-videos.mjs para filmar la animación cuadro a cuadro. */
    grabacion?: { duracion: number; cuadro: (t: number) => Promise<string> }
  }
}

const ANCHO = 1280
const ALTO = 720
const FUENTE = 'Inter, ui-sans-serif, system-ui, sans-serif'

function partirLineas(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const lineas: string[] = []
  let linea = ''
  for (const palabra of texto.split(/\s+/)) {
    const prueba = linea ? `${linea} ${palabra}` : palabra
    if (ctx.measureText(prueba).width > ancho && linea) {
      lineas.push(linea)
      linea = palabra
    } else {
      linea = prueba
    }
  }
  if (linea) lineas.push(linea)
  return lineas
}

function caja(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

/**
 * Arma el cuadro final: la imagen 3D, las etiquetas de medida (que en la web son
 * elementos HTML encima del 3D) y los rótulos con el paso.
 */
function componer(gl: HTMLCanvasElement, ficha: FichaTecnica, a: Animacion, t: number): string {
  const lienzo = document.createElement('canvas')
  lienzo.width = ANCHO
  lienzo.height = ALTO
  const ctx = lienzo.getContext('2d')!
  ctx.drawImage(gl, 0, 0, ANCHO, ALTO)
  const base = gl.getBoundingClientRect()

  // Etiquetas de las marcas, donde drei las dejó en la pantalla.
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = `600 14px ${FUENTE}`
  for (const el of document.querySelectorAll<HTMLElement>('[data-etiqueta]')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0) continue
    const texto = el.textContent ?? ''
    const w = ctx.measureText(texto).width + 14
    const cx = r.left - base.left + r.width / 2
    const cy = r.top - base.top + r.height / 2
    caja(ctx, cx - w / 2, cy - 12, w, 24, 6, getComputedStyle(el).backgroundColor)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(texto, cx, cy + 1)
  }

  // Rótulo superior: técnica y paso.
  const i = pasoEn(a, t)
  const paso = ficha.pasos.find((p) => p.id === a.pasos[i].id)
  ctx.textAlign = 'left'
  const sub = `SUTURAVIS · ${ficha.nombre}`
  const titulo = `${i + 1}. ${paso?.titulo ?? ''}`
  ctx.font = `600 24px ${FUENTE}`
  const wTitulo = ctx.measureText(titulo).width
  ctx.font = `500 15px ${FUENTE}`
  const wCaja = Math.max(wTitulo, ctx.measureText(sub).width) + 36
  caja(ctx, 20, 20, wCaja, 74, 14, 'rgba(255,255,255,0.92)')
  ctx.fillStyle = '#1f7a68'
  ctx.fillText(sub, 38, 42)
  ctx.font = `600 24px ${FUENTE}`
  ctx.fillStyle = '#0f3d3e'
  ctx.fillText(titulo, 38, 72)

  // Rótulo inferior: la explicación del paso.
  if (paso) {
    ctx.font = `400 19px ${FUENTE}`
    const lineas = partirLineas(ctx, paso.texto, ANCHO - 80)
    const alto = lineas.length * 26 + 22
    caja(ctx, 20, ALTO - 20 - alto, ANCHO - 40, alto, 14, 'rgba(255,255,255,0.92)')
    ctx.fillStyle = '#1e293b'
    lineas.forEach((l, k) => ctx.fillText(l, 40, ALTO - 20 - alto + 24 + k * 26))
  }
  return lienzo.toDataURL('image/jpeg', 0.88)
}

/** Expone cuadro(t): dibuja el segundo t y devuelve la imagen JPEG del cuadro completo. */
function Control({ reloj, ficha, a }: { reloj: React.RefObject<Reloj>; ficha: FichaTecnica; a: Animacion }) {
  const advance = useThree((s) => s.advance)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const ultimaFirma = useRef('')
  useEffect(() => {
    const dibujar = () => {
      advance(performance.now())
      return new Promise((r) => setTimeout(r, 0))
    }
    window.grabacion = {
      duracion: a.duracion,
      cuadro: async (t) => {
        reloj.current.t = t
        const c = camaraQueSigue(a, t)
        camera.position.copy(c.pos)
        camera.lookAt(c.mira)
        await dibujar()
        // Si cambiaron las marcas, React las monta después del primer dibujo: se dibuja otra vez.
        const firma = evaluar(a, t).marcas.map((m) => `${m.tipo}:${m.texto}`).join('|')
        if (firma !== ultimaFirma.current) {
          ultimaFirma.current = firma
          await new Promise((r) => setTimeout(r, 30))
          await dibujar()
        }
        return componer(gl.domElement, ficha, a, t)
      },
    }
    return () => {
      delete window.grabacion
    }
  }, [reloj, ficha, a, advance, gl, camera])
  return null
}

/**
 * Página sin menú, de 1280 × 720, para grabar los videos MP4 de cada técnica.
 * No se enlaza desde la web: la abre el script de grabación.
 */
export default function GrabarNudoPage() {
  const [q] = useSearchParams()
  const ficha = tecnicas.find((t) => t.id === q.get('tecnica')) ?? tecnicas[0]
  const a = useMemo(() => obtenerAnimacion(ficha.id), [ficha.id])
  const reloj = useRef<Reloj>({ t: 0, reproduciendo: false, velocidad: 1 })
  const c0 = camara('cirujano', a.herida)

  return (
    <div className="relative overflow-hidden bg-[#eef3f1]" style={{ width: ANCHO, height: ALTO }}>
      <Canvas
        frameloop="never"
        dpr={1}
        shadows
        gl={{ antialias: false, preserveDrawingBuffer: true }}
        camera={{ position: c0.pos.toArray(), fov: 35, near: 0.5, far: 2000 }}
        onCreated={({ camera }) => camera.lookAt(c0.mira)}
      >
        <Luces />
        <SuturaEscena animacion={a} reloj={reloj} vista={{ transparente: false, corte: true, marcas: true }} />
        <Control reloj={reloj} ficha={ficha} a={a} />
      </Canvas>
    </div>
  )
}
