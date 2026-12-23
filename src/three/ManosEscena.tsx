import { useFrame } from '@react-three/fiber'
import { use, useEffect, useMemo, useRef, useState } from 'react'
import { Color, Matrix4, MeshStandardMaterial, type Bone, type Mesh, type Object3D, type SkinnedMesh } from 'three'
import { GLTFLoader, SkeletonUtils } from 'three-stdlib'
import urlMano from '../assets/mano.glb?url'
import { articular, matrizMano, type Lado, type Mano } from '../nudos/mano'
import { REPOSO } from '../nudos/manoReposo'
import { remuestrear } from '../nudos/geometria'
import { RADIO_CORDON, TUBO } from '../nudos/manual'
import { evaluar, type Animacion, type Marca } from '../nudos/motor'
import DibujoMarca from './DibujoMarca'
import type { OpcionesVista, Reloj } from './SuturaEscena'
import { texturaCampo } from './tejidoGeometry'
import { escribirTubo, geometriaTubo, N_HILO } from './tuboHilo'

/** El cabo corto y el largo van de distinto color para seguirlos; en la realidad son el mismo hilo. */
const COLORES = [new Color('#1f4fd1'), new Color('#ea7a17')]
const GUANTE = '#efe3cf'

/** Al publicar, el modelo de la mano (95 kB) viaja dentro del código; en desarrollo es un archivo aparte. */
async function cargarMano() {
  const datos = urlMano.startsWith('data:')
    ? Uint8Array.from(atob(urlMano.slice(urlMano.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer
    : await (await fetch(urlMano)).arrayBuffer()
  return new GLTFLoader().parseAsync(datos, '')
}
const modeloMano = cargarMano()

interface ManoLista {
  objeto: Object3D
  huesos: Record<string, Bone>
  reposo: Record<string, Matrix4>
  material: MeshStandardMaterial
}

function prepararMano(escena: Object3D): ManoLista {
  const objeto = SkeletonUtils.clone(escena)
  const huesos: Record<string, Bone> = {}
  const reposo: Record<string, Matrix4> = {}
  const material = new MeshStandardMaterial({ color: GUANTE, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 })
  objeto.traverse((o) => {
    if (o.name in REPOSO) {
      o.updateMatrix()
      huesos[o.name] = o as Bone
      reposo[o.name] = o.matrix.clone()
      o.matrixAutoUpdate = false
    }
    if ((o as Mesh).isMesh) {
      const m = o as SkinnedMesh
      m.material = material
      m.castShadow = true
      m.receiveShadow = true
      m.frustumCulled = false
    }
  })
  objeto.matrixAutoUpdate = false
  return { objeto, huesos, reposo, material }
}

// El modelo está en metros y las animaciones calculan en milímetros.
const A_METROS = new Matrix4().makeScale(0.001, 0.001, 0.001)
const A_MM = new Matrix4().makeScale(1000, 1000, 1000)
const tmp = new Matrix4()

function moverMano(l: ManoLista, m: Mano, lado: Lado) {
  l.objeto.matrix.copy(matrizMano(m, lado)).multiply(A_MM)
  const art = articular(m.gesto)
  for (const k in l.huesos) {
    tmp.copy(A_METROS).multiply(art[k]).multiply(A_MM)
    l.huesos[k].matrix.multiplyMatrices(tmp, l.reposo[k])
  }
  l.objeto.updateMatrixWorld(true)
}

interface Props {
  animacion: Animacion
  reloj: React.RefObject<Reloj>
  vista: OpcionesVista
  onTiempo?: (t: number) => void
}

/** Los nudos a mano: un tubo de práctica, el cordón con un color por cabo y dos manos con guantes. */
export default function ManosEscena({ animacion, reloj, vista, onTiempo }: Props) {
  const { scene } = use(modeloMano)
  const manos = useMemo(() => ({ izq: prepararMano(scene), der: prepararMano(scene) }), [scene])
  useEffect(() => {
    for (const l of [manos.izq, manos.der]) {
      l.material.transparent = vista.transparente
      l.material.opacity = vista.transparente ? 0.38 : 1
      l.material.needsUpdate = true
    }
  }, [manos, vista.transparente])
  const tubos = useMemo(() => COLORES.map(() => geometriaTubo()), [])
  useEffect(() => () => tubos.forEach((t) => t.dispose()), [tubos])
  const campo = useMemo(() => {
    const c = texturaCampo()
    c.repeat.set(20, 20)
    return c
  }, [])
  useEffect(() => () => campo.dispose(), [campo])
  const buffers = useMemo(() => ({ pts: new Float32Array(N_HILO * 3), marcas: new Uint8Array(N_HILO) }), [])
  const ultimoAviso = useRef(0)
  const firma = useRef('')
  const [marcas, setMarcas] = useState<Marca[]>([])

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
    if (e.manos) {
      moverMano(manos.izq, e.manos.izq, 'izq')
      moverMano(manos.der, e.manos.der, 'der')
    }
    e.hilo.slice(0, 2).forEach((h, k) => {
      remuestrear(h.p, h.r, N_HILO, buffers.pts, buffers.marcas)
      escribirTubo(tubos[k], buffers.pts, buffers.marcas, RADIO_CORDON, COLORES[k])
    })
    const f = e.marcas.map((m) => `${m.tipo}:${m.texto}`).join('|')
    if (f !== firma.current) {
      firma.current = f
      setMarcas(e.marcas)
    }
    const ahora = performance.now()
    if (onTiempo && ahora - ultimoAviso.current > 90) {
      ultimoAviso.current = ahora
      onTiempo(r.t)
    }
  })

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -1.2, 0]} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshLambertMaterial map={campo} />
      </mesh>
      {/* Base de práctica con el tubo que hace de vaso. */}
      <mesh position={[0, -0.6, 0]} receiveShadow castShadow>
        <boxGeometry args={[34, 1.2, 24]} />
        <meshPhongMaterial color="#d9dee3" shininess={20} />
      </mesh>
      <mesh rotation-z={Math.PI / 2} position={[0, TUBO.y, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TUBO.radio, TUBO.radio, 30, 40, 1]} />
        <meshPhongMaterial color="#d9837c" shininess={50} specular="#7a5555" />
      </mesh>
      {[-15.4, 15.4].map((x) => (
        <mesh key={x} position={[x, TUBO.y / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.2, TUBO.y + 1, 6]} />
          <meshPhongMaterial color="#b9c2ca" />
        </mesh>
      ))}
      <primitive object={manos.izq.objeto} />
      <primitive object={manos.der.objeto} />
      {tubos.map((g, k) => (
        <mesh key={k} geometry={g} frustumCulled={false} castShadow>
          <meshPhongMaterial vertexColors shininess={40} specular="#8899aa" />
        </mesh>
      ))}
      {vista.marcas && marcas.map((m, i) => <DibujoMarca key={`${m.tipo}-${m.texto}-${i}`} m={m} />)}
    </>
  )
}
