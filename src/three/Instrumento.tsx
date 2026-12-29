import { useEffect, useRef } from 'react'
import { Matrix4, type Group } from 'three'
import type { Porta } from '../nudos/motor'
import type { Herramienta } from './herramientas'
import { matrizPose } from './instrumentoGeometry'
import { satinar } from './InstrumentoMesh'

// El mismo acero cepillado de la biblioteca de instrumentos.
const ACERO = { color: '#c9d0d5', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.25, onBeforeCompile: satinar }
const OSCURO = { color: '#6f7a82', metalness: 0.9, roughness: 0.5, envMapIntensity: 0.9 }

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
