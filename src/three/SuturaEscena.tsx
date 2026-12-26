import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { BufferAttribute, DoubleSide, Matrix4, Plane, SphereGeometry, Vector3, type Group, type Material, type Mesh } from 'three'
import { instrumentos } from '../content'
import { remuestrear, suavizar } from '../nudos/geometria'
import { evaluar, type Animacion, type Cierre, type Diente, type Escena, type Herida, type Marca, type Porta } from '../nudos/motor'
import { moverHilo } from '../nudos/tejido'
import DibujoMarca from './DibujoMarca'
import { escribirTubo, geometriaTubo, N_HILO } from './tuboHilo'
import ManosEscena from './ManosEscena'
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

const MAX_TROZOS = 4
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
function TejidoEscena({ animacion, reloj, vista, onTiempo }: Props) {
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

/** La escena que corresponde: nudos a mano (dos manos y un tubo) o sutura con instrumentos sobre tejido. */
export default function SuturaEscena(props: Props) {
  return props.animacion.aMano ? (
    <Suspense fallback={null}>
      <ManosEscena {...props} />
    </Suspense>
  ) : (
    <TejidoEscena {...props} />
  )
}
