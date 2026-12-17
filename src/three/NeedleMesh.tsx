import { useEffect, useMemo } from 'react'
import { CatmullRomCurve3, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import type { ParametrosAguja } from '../content/schema'
import { esEngarce, geometriaAguja, mallaAguja } from './needleGeometry'

const ACERO = { color: '#aeb6bd', metalness: 0.95, roughness: 0.25, envMapIntensity: 1.2 }

/**
 * Aguja 3D apoyada sobre la mesa (plano XZ), con el lado convexo hacia arriba
 * de la pantalla cuando se mira desde arriba. Muestra también el comienzo del
 * hilo (agujas engarzadas) o el ojo (agujas con ojo).
 */
export default function NeedleMesh({ parametros }: { parametros: ParametrosAguja }) {
  const geometria = useMemo(() => geometriaAguja(parametros), [parametros])
  useEffect(() => () => geometria.dispose(), [geometria])

  const radio = parametros.diametroMm / 2
  const union = useMemo(
    () => mallaAguja(parametros, { segmentosLargo: 8, segmentosContorno: 3 }).union,
    [parametros],
  )

  const hilo = useMemo(() => {
    if (!esEngarce(parametros.union)) return null
    // Un tramo corto de hilo que salen del engarce y caen en una curva suave.
    const largo = Math.max(3, parametros.largoMm * 0.45)
    const { x, y, dx, dy } = union
    const lateral = [-dy, dx]
    const puntos = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const d = f * largo
      const desvio = Math.sin(f * Math.PI) * largo * 0.12
      return new Vector3(x + dx * d + lateral[0] * desvio, y + dy * d + lateral[1] * desvio, 0)
    })
    return new TubeGeometry(new CatmullRomCurve3(puntos), 64, Math.max(0.05, radio * 0.42), 10, false)
  }, [parametros.union, parametros.largoMm, union, radio])
  useEffect(() => () => hilo?.dispose(), [hilo])

  const ojo = useMemo(() => {
    if (esEngarce(parametros.union)) return null
    // Ojo: un anillo ovalado en el extremo. El ojo francés tiene una ranura
    // en el extremo por donde el hilo entra a presión.
    const abierto = parametros.union === 'ojo_frances'
    const arco = abierto ? Math.PI * 2 - 0.55 : Math.PI * 2
    const g = new TorusGeometry(radio * 1.1, radio * 0.45, 12, 48, arco)
    if (abierto) g.rotateZ(0.275) // la ranura queda en el extremo, lejos del cuerpo
    return g
  }, [parametros.union, radio])
  useEffect(() => () => ojo?.dispose(), [ojo])

  const anguloUnion = Math.atan2(union.dy, union.dx)
  const largoOjo = radio * 1.1 * 2.2

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, radio, 0]}>
      <mesh geometry={geometria} castShadow>
        <meshStandardMaterial {...ACERO} />
      </mesh>
      {hilo && (
        <mesh geometry={hilo}>
          <meshStandardMaterial color="#6b4fa0" roughness={0.6} metalness={0} />
        </mesh>
      )}
      {ojo && (
        <mesh
          geometry={ojo}
          position={[union.x + union.dx * largoOjo * 0.85, union.y + union.dy * largoOjo * 0.85, 0]}
          rotation={[0, 0, anguloUnion]}
          scale={[2.2, 1, 0.6]}
        >
          <meshStandardMaterial {...ACERO} />
        </mesh>
      )}
    </group>
  )
}
