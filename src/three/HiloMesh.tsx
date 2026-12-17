import { useEffect, useMemo } from 'react'
import type { FichaHilo } from '../content/schema'
import { geometriaHilo } from './hiloGeometry'

/** Largo del tramo que se muestra, en diámetros de hilo. */
const LARGO = 7

/**
 * Tramos de hilo muy ampliados, uno encima del otro (el primero, arriba).
 * Todos se dibujan con el mismo diámetro para comparar la estructura,
 * no el calibre.
 */
export default function HiloMesh({ hilos }: { hilos: FichaHilo[] }) {
  return (
    <group position={[0, ((hilos.length - 1) * 2) / 2 + 0.5, 0]}>
      {hilos.map((h, i) => (
        <Tramo key={h.id} hilo={h} y={-i * 2} />
      ))}
    </group>
  )
}

function Tramo({ hilo, y }: { hilo: FichaHilo; y: number }) {
  const geometria = useMemo(() => geometriaHilo(hilo.estructura, 1, LARGO), [hilo.estructura])
  useEffect(() => () => geometria.dispose(), [geometria])
  const liso = hilo.estructura === 'monofilamento'
  return (
    <mesh geometry={geometria} position={[0, y, 0]}>
      <meshStandardMaterial
        color={hilo.color.hex}
        roughness={liso ? 0.22 : 0.62}
        metalness={0}
        envMapIntensity={liso ? 1.1 : 0.5}
      />
    </mesh>
  )
}
