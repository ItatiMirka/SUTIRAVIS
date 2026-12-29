import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, DoubleSide, PlaneGeometry } from 'three'
import { ESTRECHA, HONDURA, TUBO, VASO } from '../nudos/manual'
import type { Escena, Porta } from '../nudos/motor'
import { hacerHemostatica, hacerMixter } from './herramientas'
import Instrumento from './Instrumento'

// Sobre qué se anuda a mano: un tubo de práctica, un vaso cortado con su pinza
// o un tubo en el fondo de una caja.

function Base() {
  return (
    <RoundedBox args={[34, 1.2, 24]} radius={0.5} smoothness={3} position={[0, -0.6, 0]} receiveShadow castShadow>
      <meshPhongMaterial color="#9fabb3" shininess={30} specular="#445" />
    </RoundedBox>
  )
}

/** Tubo de `largo` unidades con sus dos soportes. */
function Tubo({ largo }: { largo: number }) {
  const e = largo / 2
  return (
    <>
      <mesh rotation-z={Math.PI / 2} position={[0, TUBO.y, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TUBO.radio, TUBO.radio, largo, 48, 1, true]} />
        <meshPhysicalMaterial color="#b9433f" roughness={0.36} clearcoat={0.5} clearcoatRoughness={0.3} envMapIntensity={0.6} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh rotation-y={(s * Math.PI) / 2} position={[s * e, TUBO.y, 0]}>
            <ringGeometry args={[TUBO.radio * 0.68, TUBO.radio, 40]} />
            <meshLambertMaterial color="#d8716a" side={DoubleSide} />
          </mesh>
          <mesh rotation-z={Math.PI / 2} position={[s * (e - 1.9), TUBO.y, 0]}>
            <cylinderGeometry args={[TUBO.radio * 0.68, TUBO.radio * 0.68, 3.7, 32, 1, true]} />
            <meshLambertMaterial color="#6f1f1f" side={DoubleSide} />
          </mesh>
          <RoundedBox args={[1.4, TUBO.y, Math.min(7, largo / 3)]} radius={0.5} smoothness={3} position={[s * (e - 1.5), TUBO.y / 2 - 0.3, 0]} castShadow receiveShadow>
            <meshPhongMaterial color="#7f8d97" shininess={30} specular="#445" />
          </RoundedBox>
        </group>
      ))}
    </>
  )
}

export function TuboPractica() {
  return (
    <>
      <Base />
      <Tubo largo={33} />
    </>
  )
}

/** Un cilindro transparente con el tubo en el fondo: hay que bajar el nudo con el dedo. */
export function CajaProfunda() {
  const alto = TUBO.y + TUBO.radio + HONDURA - 1.5
  const r = 9.5
  return (
    <>
      <Base />
      <Tubo largo={15} />
      <mesh position={[0, alto / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[r, r, alto, 72, 1, true]} />
        <meshPhysicalMaterial color="#cfe6f2" transparent opacity={0.2} roughness={0.1} clearcoat={1} side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, alto, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[r, 0.32, 12, 96]} />
        <meshPhysicalMaterial color="#9cc3d6" transparent opacity={0.75} roughness={0.15} clearcoat={1} />
      </mesh>
    </>
  )
}

const LARGO = 60
const VUELTA = 40
const DESDE = -26

/** El vaso: un cilindro que termina aplastado por la pinza y se estrecha bajo la ligadura. */
function deformarVaso(g: PlaneGeometry, ligado: number, sostenido: number) {
  const p = g.attributes.position as BufferAttribute
  for (let j = 0; j <= LARGO; j++) {
    const f = j / LARGO
    // Más anillos cerca de la ligadura y del extremo.
    const x = DESDE + (VASO.fin - DESDE) * (1 - (1 - f) ** 1.8)
    const cuello = ligado * ESTRECHA * Math.exp(-((x / 1.1) ** 2))
    // Más allá de la ligadura el muñón queda aplastado, y al soltar la pinza se redondea un poco.
    const chato = Math.min(1, Math.max(0, (x - 0.9) / 2)) * (0.62 + 0.3 * sostenido)
    const vacio = 0.12 * ligado * Math.min(1, Math.max(0, x / 2))
    const r = (TUBO.radio - cuello) * (1 - vacio)
    for (let i = 0; i <= VUELTA; i++) {
      const a = (i / VUELTA) * Math.PI * 2
      const k = j * (VUELTA + 1) + i
      const borde = j === LARGO ? 0.12 * Math.sin(a * 5) + 0.08 * Math.sin(a * 9 + 1) : 0
      p.setXYZ(k, x + borde, TUBO.y + Math.cos(a) * r * (1 - chato * 0.9), Math.sin(a) * r * (1 + chato * 0.32))
    }
  }
  p.needsUpdate = true
  g.computeVertexNormals()
}

/** Vaso cortado: la pinza hemostática lo cierra hasta que la primera lazada queda apretada. */
export function VasoCortado({ mover }: { mover: React.RefObject<((e: Escena) => void) | null> }) {
  const g = useMemo(() => new PlaneGeometry(1, 1, VUELTA, LARGO), [])
  useEffect(() => () => g.dispose(), [g])
  const pinza = useMemo(hacerHemostatica, [])
  const moverPinza = useRef<((p: Porta | null) => void) | null>(null)
  useEffect(() => {
    let antes = ''
    mover.current = (e) => {
      moverPinza.current?.(e.porta)
      const ligado = e.cierre[0]?.f ?? 0
      const sostenido = e.porta ? 1 - Math.min(1, e.porta.apertura / 0.55) : 0
      const firma = `${ligado.toFixed(3)} ${sostenido.toFixed(3)}`
      if (firma !== antes) deformarVaso(g, ligado, sostenido)
      antes = firma
    }
    return () => {
      mover.current = null
    }
  }, [g, mover])
  return (
    <>
      <Base />
      <mesh geometry={g} castShadow receiveShadow frustumCulled={false}>
        <meshPhysicalMaterial color="#b5403c" roughness={0.34} clearcoat={0.6} clearcoatRoughness={0.25} envMapIntensity={0.6} side={DoubleSide} />
      </mesh>
      <RoundedBox args={[1.6, TUBO.y, 7]} radius={0.5} smoothness={3} position={[-14.5, TUBO.y / 2 - 0.6, 0]} castShadow receiveShadow>
        <meshPhongMaterial color="#7f8d97" shininess={30} specular="#445" />
      </RoundedBox>
      <Instrumento h={pinza} mover={moverPinza} />
    </>
  )
}

/** Vaso entero: el hilo lo rodea y lo estrecha al apretar la primera lazada. */
export function VasoContinuo({ mover }: { mover: React.RefObject<((e: Escena) => void) | null> }) {
  const g = useMemo(() => new PlaneGeometry(1, 1, VUELTA, LARGO), [])
  useEffect(() => () => g.dispose(), [g])
  const pinza = useMemo(hacerMixter, [])
  const moverPinza = useRef<((p: Porta | null) => void) | null>(null)
  useEffect(() => {
    let antes = -1
    mover.current = (e) => {
      moverPinza.current?.(e.porta)
      const ligado = e.cierre[0]?.f ?? 0
      if (ligado === antes) return
      antes = ligado
      const p = g.attributes.position as BufferAttribute
      for (let j = 0; j <= LARGO; j++) {
        // Más anillos cerca de la ligadura.
        const s = (j / LARGO) * 2 - 1
        const x = 24 * Math.sign(s) * Math.abs(s) ** 1.7
        const cuello = ligado * ESTRECHA * Math.exp(-((x / 1.1) ** 2))
        // Más allá de la ligadura llega menos sangre: el vaso queda algo más fino.
        const vacio = 0.16 * ligado * Math.min(1, Math.max(0, x / 3))
        const r = (TUBO.radio - cuello) * (1 - vacio) * (1 + 0.025 * Math.sin(x * 0.7))
        for (let i = 0; i <= VUELTA; i++) {
          const a = (i / VUELTA) * Math.PI * 2
          p.setXYZ(j * (VUELTA + 1) + i, x, TUBO.y + Math.cos(a) * r, Math.sin(a) * r)
        }
      }
      p.needsUpdate = true
      g.computeVertexNormals()
    }
    return () => {
      mover.current = null
    }
  }, [g, mover])
  return (
    <>
      <Base />
      <mesh geometry={g} castShadow receiveShadow frustumCulled={false}>
        <meshPhysicalMaterial color="#b5403c" roughness={0.34} clearcoat={0.6} clearcoatRoughness={0.25} envMapIntensity={0.6} side={DoubleSide} />
      </mesh>
      {[-14.5, 14.5].map((x) => (
        <RoundedBox key={x} args={[1.6, TUBO.y, 7]} radius={0.5} smoothness={3} position={[x, TUBO.y / 2 - 0.6, 0]} castShadow receiveShadow>
          <meshPhongMaterial color="#7f8d97" shininess={30} specular="#445" />
        </RoundedBox>
      ))}
      <Instrumento h={pinza} mover={moverPinza} />
    </>
  )
}
