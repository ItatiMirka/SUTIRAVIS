import { useEffect, useMemo, useRef } from 'react'
import { CatmullRomCurve3, CanvasTexture, DoubleSide, Object3D, Quaternion, TubeGeometry, Vector3, type Group, type InstancedMesh, type Plane } from 'three'
import type { Animacion, Escena, Herida } from '../nudos/motor'
import { moverHilo, quiebre } from '../nudos/tejido'
import { lienzo } from './texturas'

// Lo que acompaña al tejido: los orificios que deja la aguja y los tubos
// (drenajes, capitones) que se apoyan en él.

/** Se llama en cada cuadro con la escena y el segundo. */
export type Movible = (e: Escena, t: number) => void

const FRENTE = new Vector3(0, 0, 1)
const ayuda = new Object3D()
const lugar = new Vector3()
const giro = new Quaternion()

function llevar(h: Herida, e: Escena, p: Vector3, destino: Vector3) {
  destino.copy(p)
  if (h.forma !== 'transversal') {
    // El borde hundido por la aguja se lleva el orificio con él.
    for (const c of e.empuje) destino.y += c.f * Math.exp(-(((p.x - c.x) ** 2 + (p.z - c.z) ** 2) / 1.7))
  }
  moverHilo(h, e.cierre, destino)
  destino.z += quiebre(h, destino.x, destino.z)
  return destino
}

/** Halo enrojecido alrededor del orificio. */
function texturaHalo(): CanvasTexture {
  const { c, ctx } = lienzo(64, 64)
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 31)
  g.addColorStop(0, 'rgba(70,6,10,1)')
  g.addColorStop(0.24, 'rgba(110,14,18,0.9)')
  g.addColorStop(0.5, 'rgba(150,34,32,0.38)')
  g.addColorStop(1, 'rgba(165,50,44,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

/** Cada orificio aparece cuando la aguja perfora y se mueve con el tejido; a los pocos segundos asoma una gota. */
export function Punciones({ animacion, mover, planos }: { animacion: Animacion; mover: React.RefObject<Movible | null>; planos: Plane[] }) {
  const lista = animacion.punciones
  const halo = useMemo(texturaHalo, [])
  useEffect(() => () => halo.dispose(), [halo])
  const orificios = useRef<InstancedMesh>(null)
  const gotas = useRef<InstancedMesh>(null)
  useEffect(() => {
    mover.current = (e, t) => {
      const a = orificios.current
      const b = gotas.current
      if (!a || !b) return
      lista.forEach((q, i) => {
        const edad = t - q.t
        llevar(animacion.herida, e, q.p, lugar)
        giro.setFromUnitVectors(FRENTE, q.normal)
        ayuda.quaternion.copy(giro)
        ayuda.position.copy(lugar).addScaledVector(q.normal, 0.045)
        ayuda.scale.setScalar(edad > 0 ? Math.min(1, 0.4 + edad * 1.2) : 0)
        ayuda.updateMatrix()
        a.setMatrixAt(i, ayuda.matrix)
        // El tendón casi no sangra.
        const k = animacion.herida.tejido === 'tendon' ? 0 : Math.min(1, Math.max(0, (edad - 1.5) / 4))
        ayuda.position.copy(lugar).addScaledVector(q.normal, 0.01)
        ayuda.scale.set(k, k, k * 0.5)
        ayuda.updateMatrix()
        b.setMatrixAt(i, ayuda.matrix)
      })
      a.instanceMatrix.needsUpdate = true
      b.instanceMatrix.needsUpdate = true
    }
    return () => {
      mover.current = null
    }
  }, [animacion, lista, mover])
  if (lista.length === 0) return null
  return (
    <>
      <instancedMesh key={`o${animacion.id}`} ref={orificios} args={[undefined, undefined, lista.length]} frustumCulled={false} renderOrder={1}>
        <planeGeometry args={[1.4, 1.4]} />
        <meshBasicMaterial map={halo} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} clippingPlanes={planos} clipIntersection />
      </instancedMesh>
      <instancedMesh key={`g${animacion.id}`} ref={gotas} args={[undefined, undefined, lista.length]} frustumCulled={false}>
        <sphereGeometry args={[0.27, 14, 10]} />
        <meshPhongMaterial color="#8c1118" specular="#e8b0b0" shininess={110} clippingPlanes={planos} clipIntersection />
      </instancedMesh>
    </>
  )
}

/** Tubos de goma o silicona, huecos, apoyados en el tejido o que salen de él. */
export function TubosTejido({ herida, mover }: { herida: Herida; mover: React.RefObject<Movible | null> }) {
  const lista = useMemo(() => (herida.tubos ?? []).map((t) => {
    const curva = new CatmullRomCurve3(t.recorrido)
    const n = Math.max(12, t.recorrido.length * 10)
    const centro = t.recorrido.reduce((s, p) => s.add(p), new Vector3()).divideScalar(t.recorrido.length)
    return { t, centro, fuera: new TubeGeometry(curva, n, t.radio, 28), dentro: new TubeGeometry(curva, n, t.radio * 0.68, 24) }
  }), [herida])
  useEffect(() => () => lista.forEach((x) => [x.fuera, x.dentro].forEach((g) => g.dispose())), [lista])
  const grupos = useRef<(Group | null)[]>([])
  useEffect(() => {
    mover.current = (e) => lista.forEach((x, i) => {
      const g = grupos.current[i]
      if (!g || !x.t.sigue) return
      // El tubo apoya en el tejido: se corre con el punto que tiene debajo.
      lugar.set(x.centro.x, 0, x.centro.z)
      llevar(herida, { ...e, empuje: [] }, lugar.clone(), lugar)
      g.position.set(lugar.x - x.centro.x, lugar.y, lugar.z - x.centro.z)
    })
    return () => {
      mover.current = null
    }
  }, [herida, lista, mover])
  return (
    <>
      {lista.map((x, i) => (
        <group key={i} ref={(o) => { grupos.current[i] = o }}>
          <mesh geometry={x.fuera} castShadow receiveShadow>
            <meshPhysicalMaterial color={x.t.color} roughness={0.35} clearcoat={0.4} transparent opacity={0.72} envMapIntensity={0.6} side={DoubleSide} />
          </mesh>
          <mesh geometry={x.dentro}>
            <meshLambertMaterial color={x.t.color} transparent opacity={0.35} side={DoubleSide} />
          </mesh>
        </group>
      ))}
    </>
  )
}
