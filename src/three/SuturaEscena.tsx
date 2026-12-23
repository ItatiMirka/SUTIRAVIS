import { Html, Line } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Plane, SphereGeometry, Vector3, type Group, type Material, type Mesh } from 'three'
import { instrumentos } from '../content'
import { remuestrear, suavizar } from '../nudos/geometria'
import { evaluar, type Animacion, type Cierre, type Diente, type Escena, type Herida, type Marca, type Porta } from '../nudos/motor'
import { moverHilo } from '../nudos/tejido'
import { construirInstrumento, matrizPose, type InstrumentoConstruido } from './instrumentoGeometry'
import { geometriaAguja } from './needleGeometry'
import { construirTejido, deformarMalla, moverCorte, texturaCampo, texturaCapas, texturaSuperficie } from './tejidoGeometry'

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

/** Ancho de la franja de tejido que se quita en el corte (mm). */
const ANCHO_CORTE = 8

// ─── Hilo ───────────────────────────────────────────────────────────────────

const N_HILO = 900
const LADOS = 8
/** El hilo se dibuja más grueso que uno 4-0 real para que se vea. */
const RADIO_HILO = 0.16
const MAX_TROZOS = 4
const COLOR_HILO = new Color('#2450c4')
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

const punto = new Vector3()

/** Los puntos del hilo que van en el tejido se mueven con él cuando la herida se cierra. */
function cerrarHilo(pts: Float32Array, h: Herida, cierre: Cierre[]) {
  for (let i = 0; i < N_HILO; i++) {
    moverHilo(h, cierre, punto.fromArray(pts, i * 3)).toArray(pts, i * 3)
  }
}

// ─── Instrumentos ───────────────────────────────────────────────────────────

const ACERO = { color: '#d3d9de', metalness: 0.55, roughness: 0.33, envMapIntensity: 1.5 }
const OSCURO = { color: '#7d868e', metalness: 0.6, roughness: 0.45, envMapIntensity: 1 }

interface Herramienta {
  m: InstrumentoConstruido
  /** Punto del instrumento que va donde dice la pose. */
  agarre: Vector3
  escala: number
}

function modeloDe(id: string) {
  return instrumentos.find((i) => i.id === id)!.modelo
}

/** Portaagujas de tipo Mayo-Hegar, de tamaño chico para que se vea lo que pasa detrás. */
function hacerPortaagujas(): Herramienta {
  const m = construirInstrumento(modeloDe('portaagujas-mayo-hegar'))
  let zMin = Infinity
  let zMax = -Infinity
  for (const p of m.piezas) {
    p.geometria.computeBoundingBox()
    zMin = Math.min(zMin, p.geometria.boundingBox!.min.z)
    zMax = Math.max(zMax, p.geometria.boundingBox!.max.z)
  }
  const punta = m.anclas['punta'].pos
  // Punto de las mandíbulas que toma la aguja: un poco antes de la punta, en medio del espesor.
  return { m, agarre: new Vector3(punta[0] - 1.4, punta[1], (zMin + zMax) / 2), escala: 0.7 }
}

function hacerPinza(): Herramienta {
  const m = construirInstrumento(modeloDe('pinza-adson'))
  const punta = m.anclas['puntas'].pos
  return { m, agarre: new Vector3(punta[0] + 1, 0, punta[2]), escala: 1 }
}

function hacerTijera(): Herramienta {
  const modelo = modeloDe('tijera-hilo')
  const m = construirInstrumento(modelo)
  const hoja = modelo.tipo === 'anillas' ? modelo.largoMandibulaMm : 40
  // El hilo queda cerca de la punta de las hojas.
  return { m, agarre: new Vector3(hoja * 0.88, 0, 0), escala: 0.62 }
}

/** Un instrumento que sigue la pose que le da la escena en cada cuadro. */
function Instrumento({ h, mover }: { h: Herramienta; mover: React.RefObject<((p: Porta | null) => void) | null> }) {
  const raiz = useRef<Group>(null)
  const grupos = useRef<Record<string, Group | null>>({})
  useEffect(() => {
    const matriz = new Matrix4()
    mover.current = (p) => {
      const g = raiz.current
      if (!g) return
      g.visible = p !== null
      if (!p) return
      g.quaternion.copy(p.q)
      g.position.copy(h.agarre).multiplyScalar(-h.escala).applyQuaternion(p.q).add(p.p)
      const poses = h.m.pose(p.apertura)
      for (const k of h.m.grupos) {
        const o = grupos.current[k]
        if (!o) continue
        o.matrix.copy(matrizPose(poses[k], matriz))
        o.matrixWorldNeedsUpdate = true
      }
    }
    return () => {
      mover.current = null
    }
  }, [h, mover])
  useEffect(() => () => h.m.piezas.forEach((p) => p.geometria.dispose()), [h])
  return (
    <group ref={raiz} scale={h.escala} visible={false}>
      {h.m.grupos.map((g) => (
        <group key={g} ref={(o) => { grupos.current[g] = o }} matrixAutoUpdate={false}>
          {h.m.piezas
            .filter((p) => p.grupo === g)
            .map((p, i) => (
              <mesh key={i} geometry={p.geometria} castShadow>
                <meshStandardMaterial {...(p.material === 'oscuro' ? OSCURO : ACERO)} />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  )
}

/** Corona de un diente: un bloque redondeado, más ancho arriba que en el cuello. */
function Corona({ d }: { d: Diente }) {
  const g = useMemo(() => {
    const e = new SphereGeometry(1, 36, 28)
    const pos = e.getAttribute('position') as BufferAttribute
    const cuadrar = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k
    for (let i = 0; i < pos.count; i++) {
      const y = cuadrar(pos.getY(i), 0.55)
      const cuello = 0.8 + 0.2 * Math.min(1, Math.max(0, y + 0.6))
      const x = cuadrar(pos.getX(i), 0.62) * cuello
      const z = cuadrar(pos.getZ(i), 0.62) * cuello
      // Surco en la cara de arriba.
      const surco = y > 0.8 ? 0.16 * Math.exp(-((z / 0.3) ** 2)) + 0.08 * Math.exp(-((x / 0.25) ** 2)) : 0
      pos.setXYZ(i, (x * d.ancho) / 2, (y - surco) * (d.alto / 2 + 1), (z * d.fondo) / 2)
    }
    e.computeVertexNormals()
    return e
  }, [d])
  useEffect(() => () => g.dispose(), [g])
  return (
    <mesh geometry={g} position={[d.x, d.alto / 2 - 1, d.z]} castShadow receiveShadow>
      <meshPhysicalMaterial color="#efe6d2" roughness={0.32} clearcoat={0.5} clearcoatRoughness={0.25} envMapIntensity={0.8} />
    </mesh>
  )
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
 * aguja, el portaagujas, la pinza, la tijera y el hilo. Todo sale de evaluar(t).
 */
export default function SuturaEscena({ animacion, reloj, vista, onTiempo }: Props) {
  const herida = animacion.herida
  const tipo = herida.tejido ?? 'piel'
  const tejido = useMemo(() => construirTejido(herida), [herida])
  useEffect(() => () => [...tejido.superficies, ...tejido.paredes, ...tejido.corte].forEach((m) => m.geometria.dispose()), [tejido])
  const tex = useMemo(() => ({ capas: texturaCapas(tipo), sup: texturaSuperficie(tipo) }), [tipo])
  useEffect(() => () => [tex.capas, tex.sup.color, tex.sup.relieve].forEach((x) => x.dispose()), [tex])
  const campo = useMemo(() => {
    const c = texturaCampo()
    c.repeat.set(26, 26)
    return c
  }, [])
  useEffect(() => () => campo.dispose(), [campo])
  const aguja = useMemo(() => geometriaAguja(animacion.aguja), [animacion.aguja])
  useEffect(() => () => aguja.dispose(), [aguja])
  const tubos = useMemo(() => Array.from({ length: MAX_TROZOS }, geometriaTubo), [])
  useEffect(() => () => tubos.forEach((t) => t.dispose()), [tubos])
  const herramientas = useMemo(() => ({ porta: hacerPortaagujas(), pinza: hacerPinza(), tijera: hacerTijera() }), [])
  const moverPorta = useRef<((p: Porta | null) => void) | null>(null)
  const moverPinza = useRef<((p: Porta | null) => void) | null>(null)
  const moverTijera = useRef<((p: Porta | null) => void) | null>(null)

  const refAguja = useRef<Group>(null)
  const refTubos = useRef<(Mesh | null)[]>([])
  const refCorte = useRef<Group>(null)
  const refTejido = useRef<Group>(null)
  const buffers = useMemo(() => ({ pts: new Float32Array(N_HILO * 3), marcas: new Uint8Array(N_HILO) }), [])
  const ultimoCierre = useRef('sin dibujar')
  const ultimoCorte = useRef('')
  const ultimaTenue = useRef(0)
  const ultimoAviso = useRef(0)
  const [marcas, setMarcas] = useState<Marca[]>([])
  const firmaMarcas = useRef('')
  // Corte: se quita una franja de piel delante del plano de la pasada (hacia +X, donde está la cámara).
  const planos = useMemo(() => [new Plane(new Vector3(-1, 0, 0), 0), new Plane(new Vector3(1, 0, 0), 0)], [])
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

  const transparente = vista.transparente

  function aplicar(e: Escena) {
    const clave = `${e.cierre.map((c) => `${c.x.toFixed(1)}:${c.f.toFixed(3)}`).join('|')}/${e.empuje.map((c) => `${c.x.toFixed(1)}:${c.f.toFixed(2)}`).join('|')}`
    const cambio = clave !== ultimoCierre.current
    if (cambio) {
      ultimoCierre.current = clave
      for (const m of tejido.superficies) deformarMalla(m, herida, e.cierre, e.empuje)
      for (const m of tejido.paredes) deformarMalla(m, herida, e.cierre, e.empuje)
    }

    // Corte: se quita una franja delante del plano de la pasada y se dibuja la cara con sus capas.
    const x = e.corte.x - 0.6
    const franja = vista.corte ? ANCHO_CORTE * e.corte.f : 0
    planos[0].constant = x
    planos[1].constant = -(x + franja)
    if (refCorte.current) refCorte.current.visible = franja > 0.05
    const tenue = transparente ? 1 : vista.corte ? (e.corte.tenue ?? 0) : 0
    if (tenue !== ultimaTenue.current) {
      ultimaTenue.current = tenue
      refTejido.current?.traverse((o) => {
        const m = (o as Mesh).material as Material | undefined
        if (!m) return
        const cambia = m.transparent !== tenue > 0.01
        m.transparent = tenue > 0.01
        m.opacity = 1 - 0.64 * tenue
        m.depthWrite = tenue < 0.5
        o.renderOrder = tenue > 0.01 ? 2 : 0
        if (cambia) m.needsUpdate = true
      })
    }
    const claveCorte = `${clave}@${x.toFixed(2)}`
    if (franja > 0.05 && claveCorte !== ultimoCorte.current) {
      ultimoCorte.current = claveCorte
      for (const m of tejido.corte) {
        moverCorte(m, x)
        deformarMalla(m, herida, e.cierre, e.empuje)
      }
    }

    const ga = refAguja.current
    if (ga) {
      ga.visible = e.aguja !== null
      if (e.aguja) {
        ga.position.copy(e.aguja.p)
        ga.quaternion.copy(e.aguja.q)
      }
    }

    moverPorta.current?.(e.porta)
    moverPinza.current?.(e.pinza)
    moverTijera.current?.(e.tijera)

    for (let k = 0; k < MAX_TROZOS; k++) {
      const malla = refTubos.current[k]
      if (!malla) continue
      const trozo = e.hilo[k]
      malla.visible = Boolean(trozo && trozo.p.length > 1)
      if (!trozo || trozo.p.length < 2) continue
      const liso = suavizar(trozo.p, trozo.r)
      remuestrear(liso.p, liso.r, N_HILO, buffers.pts, buffers.marcas)
      cerrarHilo(buffers.pts, herida, e.cierre)
      escribirTubo(tubos[k], buffers.pts, buffers.marcas)
    }

    // Las marcas se vuelven a dibujar solo cuando cambian.
    const firma = e.marcas.map((m) => `${m.tipo}:${m.texto}`).join('|')
    if (firma !== firmaMarcas.current) {
      firmaMarcas.current = firma
      setMarcas(e.marcas)
    }
  }

  const { x0, x1 } = tejido
  const humedo = tipo !== 'piel'

  return (
    <>
      {/* Campo quirúrgico debajo del bloque de tejido. */}
      <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2, -10.05, 0]} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshLambertMaterial map={campo} />
      </mesh>
      {/* Lo que hay más abajo: se ve en el fondo de la herida y a través de la superficie traslúcida. */}
      <mesh position={[(x0 + x1) / 2, tipo === 'intestino' ? -7.1 : -8.6, 0]} receiveShadow>
        <boxGeometry args={[x1 - x0 - 0.1, tipo === 'intestino' ? 5.8 : 2.8, 43.8]} />
        <meshLambertMaterial color={tipo === 'intestino' ? '#7f2f2c' : tipo === 'encia' ? '#d9c79c' : '#c9973a'} clippingPlanes={tipo === 'intestino' ? null : planos} clipIntersection />
      </mesh>

      {/* Phong y Lambert no usan el mapa de entorno: el tejido, que llena la pantalla, se dibuja mucho más rápido. */}
      <group ref={refTejido}>
      {tejido.superficies.map((m, i) => (
        <mesh key={i} geometry={m.geometria} receiveShadow>
          <meshPhongMaterial
            map={tex.sup.color}
            bumpMap={tex.sup.relieve}
            bumpScale={tipo === 'piel' ? 1.6 : 0.9}
            specular={humedo ? '#6b5a5a' : '#2a211d'}
            shininess={humedo ? 55 : 18}
            side={DoubleSide}
            clippingPlanes={planos}
            clipIntersection
          />
        </mesh>
      ))}
      {tejido.paredes.map((m, i) => (
        <mesh key={`p${i}`} geometry={m.geometria} receiveShadow>
          <meshLambertMaterial map={tex.capas} side={DoubleSide} clippingPlanes={planos} clipIntersection />
        </mesh>
      ))}
      <group ref={refCorte} visible={false}>
        {tejido.corte.map((m, i) => (
          <mesh key={`c${i}`} geometry={m.geometria}>
            <meshLambertMaterial map={tex.capas} side={DoubleSide} emissive="#ffffff" emissiveMap={tex.capas} emissiveIntensity={0.16} />
          </mesh>
        ))}
      </group>

      </group>

      {herida.coagulo !== undefined && (
        <mesh position={[(herida.desde + herida.hasta) / 2, herida.coagulo - 1.5, 0]} scale={[(herida.hasta - herida.desde) / 2 + 0.4, 1.7, herida.apertura / 2 + 0.4]}>
          <sphereGeometry args={[1, 28, 16]} />
          <meshPhongMaterial color="#6d0f16" specular="#8a4a4a" shininess={70} />
        </mesh>
      )}
      {herida.dientes?.map((d, i) => <Corona key={i} d={d} />)}

      <group ref={refAguja}>
        <mesh geometry={aguja} castShadow>
          <meshStandardMaterial color="#dfe5ea" metalness={0.7} roughness={0.2} envMapIntensity={1.8} />
        </mesh>
      </group>

      <Instrumento h={herramientas.porta} mover={moverPorta} />
      <Instrumento h={herramientas.pinza} mover={moverPinza} />
      <Instrumento h={herramientas.tijera} mover={moverTijera} />

      {tubos.map((g, k) => (
        <mesh key={k} geometry={g} ref={(o) => { refTubos.current[k] = o }} frustumCulled={false} castShadow>
          <meshPhongMaterial vertexColors shininess={60} specular="#7788bb" />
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
