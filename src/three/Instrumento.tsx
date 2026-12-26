import { useEffect, useRef } from 'react'
import { Matrix4, type Group } from 'three'
import type { Porta } from '../nudos/motor'
import type { Herramienta } from './herramientas'
import { matrizPose } from './instrumentoGeometry'

const ACERO = { color: '#d3d9de', metalness: 0.55, roughness: 0.33, envMapIntensity: 1.5 }
const OSCURO = { color: '#7d868e', metalness: 0.6, roughness: 0.45, envMapIntensity: 1 }

/** Un instrumento que sigue la pose que le da la escena en cada cuadro. */
export default function Instrumento({ h, mover }: { h: Herramienta; mover: React.RefObject<((p: Porta | null) => void) | null> }) {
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
