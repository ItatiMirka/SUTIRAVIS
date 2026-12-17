import { useEffect, useMemo } from 'react'
import type { ParametrosAguja } from '../content/schema'
import { geometriaAguja } from './needleGeometry'

/**
 * Aguja 3D apoyada sobre la mesa (plano XZ), con el lado convexo hacia arriba
 * de la pantalla cuando se mira desde arriba.
 */
export default function NeedleMesh({ parametros }: { parametros: ParametrosAguja }) {
  const geometria = useMemo(() => geometriaAguja(parametros), [parametros])
  useEffect(() => () => geometria.dispose(), [geometria])

  const alturaSobreMesa = parametros.diametroMm / 2

  return (
    <mesh
      geometry={geometria}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, alturaSobreMesa, 0]}
      castShadow
    >
      <meshStandardMaterial color="#aeb6bd" metalness={0.95} roughness={0.25} envMapIntensity={1.2} />
    </mesh>
  )
}
