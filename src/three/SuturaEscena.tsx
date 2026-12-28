import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { DoubleSide, Plane, Vector3, type Group, type Material, type Mesh } from 'three'
import { remuestrear, suavizar } from '../nudos/geometria'
import { evaluar, type Animacion, type Cierre, type Diente, type Escena, type Herida, type Marca, type Porta } from '../nudos/motor'
import { moverHilo, quiebre, seccion } from '../nudos/tejido'
import DibujoMarca from './DibujoMarca'
import { aspectoDe, escribirTubo, geometriaTubo, materialHilo, N_HILO, soltarHilo } from './tuboHilo'
import ManosEscena from './ManosEscena'
import { hacerPinza, hacerPortaagujas, hacerTijera, herramientasLaparoscopicas } from './herramientas'
import { Punciones, TubosTejido, type Movible } from './DetallesTejido'
import Instrumento from './Instrumento'
import { geometriaAguja } from './needleGeometry'
import { construirCampo, construirCorona, construirRodete, construirTejido, deformarMalla, moverCorte, texturaCapas, texturaSuperficie } from './tejidoGeometry'
import { texturaTela, type Textura } from './texturas'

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
    moverHilo(h, cierre, punto.fromArray(pts, i * 3))
    punto.z += quiebre(h, punto.x, punto.z)
    punto.toArray(pts, i * 3)
  }
}

/** Un diente con el rodete de encía que le abraza el cuello. */
function Corona({ d, encia }: { d: Diente; encia: Textura }) {
  const g = useMemo(() => ({ corona: construirCorona(d), rodete: construirRodete(d) }), [d])
  useEffect(() => () => [g.corona, g.rodete].forEach((x) => x.dispose()), [g])
  return (
    <group position={[d.x, 0, d.z]}>
      <mesh geometry={g.corona} position-y={-0.8} castShadow receiveShadow>
        <meshPhysicalMaterial color="#e6d9bd" vertexColors roughness={0.3} clearcoat={0.6} clearcoatRoughness={0.2} envMapIntensity={0.7} side={DoubleSide} />
      </mesh>
      <mesh geometry={g.rodete} receiveShadow>
        <meshPhongMaterial map={encia.color} specular="#6b5250" shininess={40} side={DoubleSide} />
      </mesh>
    </group>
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
  const campo = useMemo(() => ({ geometria: construirCampo(tejido.x0, tejido.x1, 10.2), ...texturaTela() }), [tejido])
  useEffect(() => () => [campo.geometria, campo.color, campo.relieve].forEach((x) => x.dispose()), [campo])
  const aspecto = useMemo(() => aspectoDe(animacion.id), [animacion.id])
  const hilo = useMemo(() => materialHilo(aspecto.trenzado), [aspecto])
  useEffect(() => () => soltarHilo(hilo), [hilo])
  const aguja = useMemo(() => geometriaAguja(animacion.aguja), [animacion.aguja])
  useEffect(() => () => aguja.dispose(), [aguja])
  const tubos = useMemo(() => Array.from({ length: MAX_TROZOS }, geometriaTubo), [])
  useEffect(() => () => tubos.forEach((t) => t.dispose()), [tubos])
  const herramientas = useMemo(() => (animacion.laparoscopia ? herramientasLaparoscopicas() : { porta: hacerPortaagujas(), pinza: hacerPinza(), tijera: hacerTijera() }), [animacion.laparoscopia])
  const moverPorta = useRef<((p: Porta | null) => void) | null>(null)
  const moverPinza = useRef<((p: Porta | null) => void) | null>(null)
  const moverTijera = useRef<((p: Porta | null) => void) | null>(null)

  const punciones = useRef<Movible>(null)
  const tubosTejido = useRef<Movible>(null)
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
    const e = evaluar(animacion, r.t)
    aplicar(e)
    punciones.current?.(e, r.t)
    tubosTejido.current?.(e, r.t)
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
    if (herida.forma === 'esquina') {
      // Todo se calcula con la herida recta: al quebrarla, la aguja va con su hilo y cada instrumento con lo que toma.
      const enAguja = e.aguja ? quiebre(herida, e.aguja.p.x, e.aguja.p.z) : 0
      if (ga && e.aguja) ga.position.z += enAguja
      const correr = (p: Porta | null) => {
        if (!p) return p
        const propio = quiebre(herida, p.p.x, p.p.z)
        const cerca = e.aguja ? Math.min(1, Math.max(0, 2 - p.p.distanceTo(e.aguja.p) / 8)) : 0
        return { ...p, p: p.p.clone().setZ(p.p.z + propio + (enAguja - propio) * cerca) }
      }
      moverPorta.current?.(correr(e.porta))
      moverPinza.current?.(correr(e.pinza))
      moverTijera.current?.(correr(e.tijera))
    } else {
      moverPorta.current?.(e.porta)
      moverPinza.current?.(e.pinza)
      moverTijera.current?.(e.tijera)
    }

    for (let k = 0; k < MAX_TROZOS; k++) {
      const malla = refTubos.current[k]
      if (!malla) continue
      const trozo = e.hilo[k]
      malla.visible = Boolean(trozo && trozo.p.length > 1)
      if (!trozo || trozo.p.length < 2) continue
      const liso = suavizar(trozo.p, trozo.r)
      remuestrear(liso.p, liso.r, N_HILO, buffers.pts, buffers.marcas)
      cerrarHilo(buffers.pts, herida, e.cierre)
      escribirTubo(tubos[k], buffers.pts, buffers.marcas, undefined, aspecto.color)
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
  // Un tendón o un vaso queda en alto, sobre una lámina de fondo.
  const suelto = herida.forma === 'transversal'
  const alto = suelto ? seccion(herida).ry * 2 - 4.6 : 0

  return (
    <>
      {/* Campo quirúrgico: una tela con ventana, apoyada sobre el tejido. */}
      {!animacion.laparoscopia && <mesh geometry={campo.geometria} position-y={suelto ? -4.4 - alto : 0} receiveShadow>
        <meshPhongMaterial map={campo.color} normalMap={campo.relieve} shininess={8} specular="#1c2b2b" side={DoubleSide} />
      </mesh>}
      <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2, suelto ? -16 - alto : -11.6, 0]}>
        <planeGeometry args={[700, 700]} />
        <meshLambertMaterial color={animacion.laparoscopia ? '#8a3f38' : '#2c6267'} />
      </mesh>
      {/* Lo que hay más abajo: se ve en el fondo de la herida y a través de la superficie traslúcida. */}
      {suelto ? (
        // Lámina de fondo, como la que se pone debajo del tendón para verlo mejor.
        <mesh rotation-x={-Math.PI / 2} position-y={-4.9 - alto} receiveShadow>
          <planeGeometry args={[34, 44]} />
          <meshLambertMaterial color="#4f8199" />
        </mesh>
      ) : (
      <mesh position={[(x0 + x1) / 2, tipo === 'intestino' ? -7.1 : -8.6, 0]} receiveShadow>
        <boxGeometry args={[x1 - x0 - 0.1, tipo === 'intestino' ? 5.8 : 2.8, 43.8]} />
        <meshLambertMaterial color={tipo === 'intestino' ? '#7f2f2c' : tipo === 'encia' ? '#d9c79c' : tipo === 'higado' ? '#6d251f' : '#c9973a'} clippingPlanes={tipo === 'intestino' ? null : planos} clipIntersection />
      </mesh>
      )}

      {/* Phong y Lambert no usan el mapa de entorno: el tejido, que llena la pantalla, se dibuja mucho más rápido. */}
      <group ref={refTejido}>
      {tejido.superficies.map((m, i) => (
        <mesh key={i} geometry={m.geometria} receiveShadow>
          <meshPhongMaterial
            map={tex.sup.color}
            normalMap={tex.sup.relieve}
            vertexColors
            specular={humedo ? '#77605e' : '#33261f'}
            shininess={humedo ? 60 : 22}
            side={DoubleSide}
            clippingPlanes={planos}
            clipIntersection
          />
        </mesh>
      ))}
      {tejido.paredes.map((m, i) => (
        <mesh key={`p${i}`} geometry={m.geometria} receiveShadow>
          <meshPhongMaterial map={tex.capas} specular="#6a4a44" shininess={50} side={DoubleSide} clippingPlanes={planos} clipIntersection />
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
      <Punciones animacion={animacion} mover={punciones} planos={planos} />
      {herida.tubos && <TubosTejido herida={herida} mover={tubosTejido} />}
      {herida.dientes?.map((d, i) => <Corona key={i} d={d} encia={tex.sup} />)}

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
          <primitive object={hilo} attach="material" />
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
