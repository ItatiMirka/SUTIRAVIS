import { Html, Line } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Plane, Vector3, type Group, type Mesh } from 'three'
import { instrumentos } from '../content'
import { remuestrear } from '../nudos/geometria'
import { evaluar, type Animacion, type Cierre, type Escena, type Herida, type Marca } from '../nudos/motor'
import { construirInstrumento, matrizPose } from './instrumentoGeometry'
import { geometriaAguja } from './needleGeometry'

/** Reloj compartido entre la escena y los controles del reproductor. */
export interface Reloj {
  t: number
  reproduciendo: boolean
  velocidad: number
}

export interface OpcionesVista {
  transparente: boolean
  /** Corte de la piel en el plano de la pasada, para ver las capas y el recorrido de la aguja. */
  corte: boolean
  marcas: boolean
}

// ─── Herida que se cierra ───────────────────────────────────────────────────

const ANCHO_Z = 22
/** Ancho de la franja de piel que se quita en el corte (mm). */
const ANCHO_CORTE = 7
const CAPAS = [
  { desde: 0, hasta: -0.5, color: '#f0c7b2' }, // epidermis
  { desde: -0.5, hasta: -3, color: '#df9a8e' }, // dermis
  { desde: -3, hasta: -10, color: '#f1d996' }, // tejido subcutáneo
]

function envolvente(h: Herida, x: number) {
  const extremo = 2.5
  return Math.sqrt(Math.min(1, Math.max(0, (x - h.desde) / extremo), Math.max(0, (h.hasta - x) / extremo)))
}

function cerrado(cierre: Cierre[], x: number) {
  let c = 0
  for (const k of cierre) c = Math.max(c, k.f * Math.exp(-(((x - k.x) / 5.5) ** 2)))
  return c
}

/** Qué tan abierta está la herida en x (0 = cerrada o fuera de la herida, 1 = abierta). */
export function abierta(h: Herida, cierre: Cierre[], x: number): number {
  return envolvente(h, x) * (1 - cerrado(cierre, x))
}

interface Bloque {
  geometria: BufferGeometry
  base: Float32Array
  lado: 1 | -1
  color: string
}

function construirPiel(h: Herida): Bloque[] {
  const x0 = h.desde - 14
  const x1 = h.hasta + 14
  const l: Bloque[] = []
  for (const capa of CAPAS) {
    for (const lado of [1, -1] as const) {
      const g = new BoxGeometry(x1 - x0, capa.desde - capa.hasta, ANCHO_Z, Math.ceil((x1 - x0) * 1.5), 1, 44)
      g.translate((x0 + x1) / 2, (capa.desde + capa.hasta) / 2, ANCHO_Z / 2)
      // El lado −1 se refleja en z: se invierte el orden de los triángulos para que las normales miren afuera.
      if (lado === -1) {
        const idx = g.getIndex()!.array as Uint16Array | Uint32Array
        for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
      }
      const pos = g.getAttribute('position') as BufferAttribute
      l.push({ geometria: g, base: Float32Array.from(pos.array as Float32Array), lado, color: capa.color })
    }
  }
  return l
}

/** Altura máxima de la eversión de los bordes (mm). */
const EVERSION = 0.55

function deformarPiel(b: Bloque, h: Herida, cierre: Cierre[]) {
  const pos = b.geometria.getAttribute('position') as BufferAttribute
  const a = pos.array as Float32Array
  const g = h.apertura / 2
  for (let i = 0; i < a.length; i += 3) {
    const z0 = b.base[i + 2]
    const y0 = b.base[i + 1]
    a[i] = b.base[i]
    // Donde la herida ya se cerró, los bordes quedan levemente evertidos (más altos junto a la línea).
    const ev = EVERSION * envolvente(h, b.base[i]) * cerrado(cierre, b.base[i]) * Math.exp(-((z0 / 1.6) ** 2)) * Math.max(0, 1 + y0 / 3)
    a[i + 1] = y0 + ev
    a[i + 2] = b.lado * (z0 + g * abierta(h, cierre, b.base[i]) * (1 - z0 / ANCHO_Z))
  }
  pos.needsUpdate = true
  b.geometria.computeVertexNormals()
  b.geometria.computeBoundingSphere()
}

// ─── Hilo ───────────────────────────────────────────────────────────────────

const N_HILO = 480
const LADOS = 8
/** El hilo se dibuja más grueso que uno 4-0 real para que se vea. */
const RADIO_HILO = 0.16
const MAX_TROZOS = 3
const COLOR_HILO = new Color('#1f3f8f')
const COLOR_RESALTE = new Color('#f59e0b')

function geometriaTubo(): BufferGeometry {
  const g = new BufferGeometry()
  const nv = N_HILO * (LADOS + 1)
  g.setAttribute('position', new BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nv * 3), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(nv * 3), 3))
  const idx: number[] = []
  for (let i = 0; i < N_HILO - 1; i++) {
    for (let j = 0; j < LADOS; j++) {
      const a = i * (LADOS + 1) + j
      const b = a + LADOS + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  g.setIndex(idx)
  return g
}

const tmp = { t: new Vector3(), n: new Vector3(), b: new Vector3(), q: new Vector3() }

/** Escribe un tubo que sigue los N_HILO puntos de `pts` (marcos por transporte paralelo). */
function escribirTubo(g: BufferGeometry, pts: Float32Array, marcas: Uint8Array) {
  const pos = g.getAttribute('position') as BufferAttribute
  const nor = g.getAttribute('normal') as BufferAttribute
  const col = g.getAttribute('color') as BufferAttribute
  const P = pos.array as Float32Array
  const Nn = nor.array as Float32Array
  const C = col.array as Float32Array
  const { t, n, b, q } = tmp
  t.set(pts[3] - pts[0], pts[4] - pts[1], pts[5] - pts[2]).normalize()
  n.set(0, 1, 0)
  if (Math.abs(t.dot(n)) > 0.9) n.set(1, 0, 0)
  for (let i = 0; i < N_HILO; i++) {
    const i0 = Math.max(0, i - 1)
    const i1 = Math.min(N_HILO - 1, i + 1)
    q.set(pts[i1 * 3] - pts[i0 * 3], pts[i1 * 3 + 1] - pts[i0 * 3 + 1], pts[i1 * 3 + 2] - pts[i0 * 3 + 2])
    if (q.lengthSq() > 1e-12) t.copy(q.normalize())
    n.sub(q.copy(t).multiplyScalar(n.dot(t)))
    if (n.lengthSq() < 1e-10) n.set(t.y, -t.x, 0.3)
    n.normalize()
    b.crossVectors(t, n)
    const c = marcas[i] ? COLOR_RESALTE : COLOR_HILO
    for (let j = 0; j <= LADOS; j++) {
      const a = (j / LADOS) * Math.PI * 2
      const cx = Math.cos(a)
      const sx = Math.sin(a)
      const k = (i * (LADOS + 1) + j) * 3
      const nx = n.x * cx + b.x * sx
      const ny = n.y * cx + b.y * sx
      const nz = n.z * cx + b.z * sx
      P[k] = pts[i * 3] + nx * RADIO_HILO
      P[k + 1] = pts[i * 3 + 1] + ny * RADIO_HILO
      P[k + 2] = pts[i * 3 + 2] + nz * RADIO_HILO
      Nn[k] = nx
      Nn[k + 1] = ny
      Nn[k + 2] = nz
      C[k] = c.r
      C[k + 1] = c.g
      C[k + 2] = c.b
    }
  }
  pos.needsUpdate = true
  nor.needsUpdate = true
  col.needsUpdate = true
  g.computeBoundingSphere()
}

/** Los puntos del hilo que van en la piel se mueven con ella cuando la herida se cierra. */
function cerrarHilo(pts: Float32Array, h: Herida, cierre: Cierre[]) {
  const g = h.apertura / 2
  for (let i = 0; i < N_HILO; i++) {
    const x = pts[i * 3]
    const y = pts[i * 3 + 1]
    const z = pts[i * 3 + 2]
    const peso = y < 1 ? 1 : Math.max(0, 1 - (y - 1) / 3)
    if (peso <= 0 || Math.abs(z) > ANCHO_Z) continue
    const c = envolvente(h, x) * cerrado(cierre, x)
    if (c <= 0) continue
    pts[i * 3 + 2] = z - Math.sign(z) * g * c * (1 - Math.abs(z) / ANCHO_Z) * peso
  }
}

// ─── Portaagujas ────────────────────────────────────────────────────────────

const FICHA_PORTA = instrumentos.find((i) => i.id === 'portaagujas-mayo-hegar')!
const ACERO = { color: '#d4d9dd', metalness: 0.45, roughness: 0.32, envMapIntensity: 1.6 }

const FICHA_PINZA = instrumentos.find((i) => i.id === 'pinza-adson')!

function usePinza() {
  return useMemo(() => {
    const m = construirInstrumento(FICHA_PINZA.modelo)
    const punta = m.anclas['puntas'].pos
    // Punto entre las dos puntas, que es el que toma el borde.
    return { m, agarre: new Vector3(punta[0] + 1, 0, punta[2]) }
  }, [])
}

function usePortaagujas() {
  return useMemo(() => {
    const m = construirInstrumento(FICHA_PORTA.modelo)
    let zMin = Infinity
    let zMax = -Infinity
    for (const p of m.piezas) {
      p.geometria.computeBoundingBox()
      zMin = Math.min(zMin, p.geometria.boundingBox!.min.z)
      zMax = Math.max(zMax, p.geometria.boundingBox!.max.z)
    }
    const punta = m.anclas['punta'].pos
    // Punto de las mandíbulas que toma la aguja: un poco antes de la punta, en medio del espesor.
    return { m, agarre: new Vector3(punta[0] - 1.4, punta[1], (zMin + zMax) / 2) }
  }, [])
}

// ─── Escena ─────────────────────────────────────────────────────────────────

interface Props {
  animacion: Animacion
  reloj: React.RefObject<Reloj>
  vista: OpcionesVista
  /** Se llama unas 10 veces por segundo con el tiempo actual (para la interfaz). */
  onTiempo?: (t: number) => void
}

/**
 * La animación de una técnica: bloque de piel con sus capas y la herida, la
 * aguja, el portaagujas Mayo-Hegar y el hilo. Todo sale de evaluar(t).
 */
export default function SuturaEscena({ animacion, reloj, vista, onTiempo }: Props) {
  const piel = useMemo(() => construirPiel(animacion.herida), [animacion.herida])
  useEffect(() => () => piel.forEach((b) => b.geometria.dispose()), [piel])
  const aguja = useMemo(() => geometriaAguja(animacion.aguja), [animacion.aguja])
  useEffect(() => () => aguja.dispose(), [aguja])
  const tubos = useMemo(() => Array.from({ length: MAX_TROZOS }, geometriaTubo), [])
  useEffect(() => () => tubos.forEach((t) => t.dispose()), [tubos])
  const porta = usePortaagujas()
  const pinza = usePinza()
  const refPinza = useRef<Group>(null)
  const refGruposPinza = useRef<Record<string, Group | null>>({})

  const refAguja = useRef<Group>(null)
  const refPorta = useRef<Group>(null)
  const refGrupos = useRef<Record<string, Group | null>>({})
  const refTubos = useRef<(Mesh | null)[]>([])
  const refTapas = useRef<(Mesh | null)[]>([])
  const buffers = useMemo(() => ({ pts: new Float32Array(N_HILO * 3), marcas: new Uint8Array(N_HILO) }), [])
  const ultimoCierre = useRef('sin dibujar')
  const ultimoAviso = useRef(0)
  const [marcas, setMarcas] = useState<Marca[]>([])
  const firmaMarcas = useRef('')
  const matriz = useMemo(() => new Matrix4(), [])
  // Corte: se quita una franja de piel delante del plano de la pasada (hacia +X, donde está la cámara).
  const planos = useMemo(() => [new Plane(new Vector3(-1, 0, 0), 0), new Plane(new Vector3(1, 0, 0), 0)], [])
  const xCorte = useRef((animacion.herida.desde + animacion.herida.hasta) / 2)
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    gl.localClippingEnabled = true
  }, [gl])

  useFrame((_, dt) => {
    const r = reloj.current
    if (!r) return
    if (r.reproduciendo) {
      // El reloj es un ref compartido con los controles: se avanza aquí a propósito.
      // eslint-disable-next-line react/immutability
      r.t = Math.min(animacion.duracion, r.t + Math.min(dt, 0.1) * r.velocidad)
      if (r.t >= animacion.duracion) r.reproduciendo = false
    }
    aplicar(evaluar(animacion, r.t))
    const ahora = performance.now()
    if (onTiempo && ahora - ultimoAviso.current > 90) {
      ultimoAviso.current = ahora
      onTiempo(r.t)
    }
  })

  function aplicar(e: Escena) {
    const clave = e.cierre.map((c) => `${c.x.toFixed(1)}:${c.f.toFixed(3)}`).join('|')
    if (clave !== ultimoCierre.current) {
      ultimoCierre.current = clave
      for (const b of piel) deformarPiel(b, animacion.herida, e.cierre)
    }

    if (e.aguja) xCorte.current = e.aguja.p.x
    planos[0].constant = xCorte.current - 0.8
    planos[1].constant = -(xCorte.current + ANCHO_CORTE)
    // Tapas del corte: la cara de cada capa en el plano de corte.
    const xc = xCorte.current - 0.8
    const zIn = (animacion.herida.apertura / 2) * abierta(animacion.herida, e.cierre, xc)
    refTapas.current.forEach((m, k) => {
      if (!m) return
      const capa = CAPAS[k >> 1]
      const lado = k % 2 ? -1 : 1
      m.position.set(xc, (capa.desde + capa.hasta) / 2, (lado * (zIn + ANCHO_Z)) / 2)
      m.scale.set(ANCHO_Z - zIn, capa.desde - capa.hasta, 1)
    })

    const ga = refAguja.current
    if (ga) {
      ga.visible = e.aguja !== null
      if (e.aguja) {
        ga.position.copy(e.aguja.p)
        ga.quaternion.copy(e.aguja.q)
      }
    }

    // La pose del portaagujas dice dónde está el punto de agarre de sus mandíbulas.
    const gp = refPorta.current
    if (gp) {
      gp.visible = e.porta !== null
      if (e.porta) {
        gp.quaternion.copy(e.porta.q)
        gp.position.copy(porta.agarre).negate().applyQuaternion(e.porta.q).add(e.porta.p)
        const poses = porta.m.pose(e.porta.apertura)
        for (const g of porta.m.grupos) {
          const o = refGrupos.current[g]
          if (!o) continue
          o.matrix.copy(matrizPose(poses[g], matriz))
          o.matrixWorldNeedsUpdate = true
        }
      }
    }

    const gz = refPinza.current
    if (gz) {
      gz.visible = e.pinza !== null
      if (e.pinza) {
        gz.quaternion.copy(e.pinza.q)
        gz.position.copy(pinza.agarre).negate().applyQuaternion(e.pinza.q).add(e.pinza.p)
        const poses = pinza.m.pose(e.pinza.apertura)
        for (const g of pinza.m.grupos) {
          const o = refGruposPinza.current[g]
          if (!o) continue
          o.matrix.copy(matrizPose(poses[g], matriz))
          o.matrixWorldNeedsUpdate = true
        }
      }
    }

    for (let k = 0; k < MAX_TROZOS; k++) {
      const malla = refTubos.current[k]
      if (!malla) continue
      const trozo = e.hilo[k]
      malla.visible = Boolean(trozo && trozo.p.length > 1)
      if (!trozo || trozo.p.length < 2) continue
      remuestrear(trozo.p, trozo.r, N_HILO, buffers.pts, buffers.marcas)
      cerrarHilo(buffers.pts, animacion.herida, e.cierre)
      escribirTubo(tubos[k], buffers.pts, buffers.marcas)
    }

    // Las marcas se vuelven a dibujar solo cuando cambian.
    const firma = e.marcas.map((m) => `${m.tipo}:${m.texto}`).join('|')
    if (firma !== firmaMarcas.current) {
      firmaMarcas.current = firma
      setMarcas(e.marcas)
    }
  }

  const transparente = vista.transparente
  const x0 = animacion.herida.desde - 14
  const x1 = animacion.herida.hasta + 14

  return (
    <>
      {/* Campo quirúrgico debajo del bloque de piel. */}
      <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2, -10.05, 0]}>
        <planeGeometry args={[(x1 - x0) * 3, 170]} />
        <meshLambertMaterial color="#5d9c92" />
      </mesh>

      {piel.map((b, i) => (
        <mesh key={i} geometry={b.geometria} renderOrder={transparente ? 2 : 0}>
          {/* Lambert y Phong no usan el mapa de entorno: la piel, que llena la pantalla, se dibuja mucho más rápido. */}
          <meshLambertMaterial
            color={b.color}
            transparent={transparente}
            opacity={transparente ? 0.38 : 1}
            depthWrite={!transparente}
            side={DoubleSide}
            clippingPlanes={vista.corte ? planos : null}
            clipIntersection
          />
        </mesh>
      ))}

      {vista.corte &&
        !transparente &&
        CAPAS.flatMap((capa, i) => [0, 1].map((j) => (
          <mesh key={`tapa-${i}-${j}`} ref={(o) => { refTapas.current[i * 2 + j] = o }} rotation-y={Math.PI / 2}>
            <planeGeometry args={[1, 1]} />
            <meshLambertMaterial color={capa.color} emissive={capa.color} emissiveIntensity={0.18} />
          </mesh>
        )))}

      <group ref={refAguja}>
        <mesh geometry={aguja}>
          <meshStandardMaterial color="#c9cfd4" metalness={0.6} roughness={0.25} envMapIntensity={1.6} />
        </mesh>
      </group>

      <group ref={refPorta}>
        {porta.m.grupos.map((g) => (
          <group key={g} ref={(o) => { refGrupos.current[g] = o }} matrixAutoUpdate={false}>
            {porta.m.piezas
              .filter((p) => p.grupo === g)
              .map((p, i) => (
                <mesh key={i} geometry={p.geometria}>
                  <meshStandardMaterial {...ACERO} />
                </mesh>
              ))}
          </group>
        ))}
      </group>

      <group ref={refPinza}>
        {pinza.m.grupos.map((g) => (
          <group key={g} ref={(o) => { refGruposPinza.current[g] = o }} matrixAutoUpdate={false}>
            {pinza.m.piezas
              .filter((p) => p.grupo === g)
              .map((p, i) => (
                <mesh key={i} geometry={p.geometria}>
                  <meshStandardMaterial {...ACERO} />
                </mesh>
              ))}
          </group>
        ))}
      </group>

      {tubos.map((g, k) => (
        <mesh key={k} geometry={g} ref={(o) => { refTubos.current[k] = o }} frustumCulled={false}>
          <meshPhongMaterial vertexColors shininess={40} specular="#555555" />
        </mesh>
      ))}

      {vista.marcas && marcas.map((m, i) => <DibujoMarca key={`${m.tipo}-${m.texto}-${i}`} m={m} />)}
    </>
  )
}

// ─── Marcas ─────────────────────────────────────────────────────────────────

function Etiqueta({ en, texto, color = '#0f3d3e' }: { en: Vector3; texto: string; color?: string }) {
  return (
    <Html position={en} center zIndexRange={[20, 0]}>
      <span
        data-etiqueta
        className="pointer-events-none rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow select-none"
        style={{ background: color }}
      >
        {texto}
      </span>
    </Html>
  )
}

function DibujoMarca({ m }: { m: Marca }) {
  switch (m.tipo) {
    case 'regla': {
      const perp = new Vector3(0.8, 0, 0)
      const pts = [m.a.clone().add(perp), m.a.clone().sub(perp), m.a, m.b, m.b.clone().add(perp), m.b.clone().sub(perp)]
      const medio = m.a.clone().lerp(m.b, 0.5).add(new Vector3(-2.5, 1.4, 0))
      return (
        <group>
          <Line points={pts} color="#0e7490" lineWidth={2.5} depthTest={false} />
          <Etiqueta en={medio} texto={m.texto} color="#0e7490" />
        </group>
      )
    }
    case 'angulo': {
      const r = 3.2
      const a = m.a.clone().normalize()
      const b = m.b.clone().normalize()
      const ang = a.angleTo(b)
      const eje = a.clone().cross(b).normalize()
      const pts: Vector3[] = []
      for (let i = 0; i <= 20; i++) pts.push(m.vertice.clone().addScaledVector(a.clone().applyAxisAngle(eje, (ang * i) / 20), r))
      const medio = m.vertice.clone().addScaledVector(a.clone().applyAxisAngle(eje, ang / 2), r + 2.4)
      return (
        <group>
          <Line points={[m.vertice.clone().addScaledVector(a, r + 1.5), m.vertice, m.vertice.clone().addScaledVector(b, r + 1.5)]} color="#be123c" lineWidth={2} depthTest={false} />
          <Line points={pts} color="#be123c" lineWidth={2.5} depthTest={false} />
          <Etiqueta en={medio} texto={m.texto} color="#be123c" />
        </group>
      )
    }
    case 'giro': {
      const e = m.eje.clone().normalize()
      const u = new Vector3(0, 1, 0).sub(e.clone().multiplyScalar(e.y)).normalize()
      const pts: Vector3[] = []
      const total = Math.PI * 1.6
      for (let i = 0; i <= 32; i++) pts.push(m.centro.clone().addScaledVector(u.clone().applyAxisAngle(e, (m.sentido * total * i) / 32), m.radio))
      const fin = pts[pts.length - 1]
      const tang = fin.clone().sub(pts[pts.length - 2]).normalize()
      const lado = tang.clone().cross(e).normalize()
      const punta = [fin.clone().addScaledVector(tang, -1.4).addScaledVector(lado, 0.9), fin.clone().addScaledVector(tang, 0.6), fin.clone().addScaledVector(tang, -1.4).addScaledVector(lado, -0.9)]
      return (
        <group>
          <Line points={pts} color={m.color} lineWidth={3} depthTest={false} />
          <Line points={punta} color={m.color} lineWidth={3} depthTest={false} />
          <Etiqueta en={m.centro.clone().add(new Vector3(0, m.radio + 2.5, 0))} texto={m.texto} color={m.color} />
        </group>
      )
    }
    case 'nota':
      return <Etiqueta en={m.en} texto={m.texto} />
  }
}
