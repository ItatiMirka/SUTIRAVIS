import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import { Matrix4, type Group } from 'three'
import type { FichaInstrumento, HojaBisturi } from '../content/schema'
import { COLOR_DEDO, LETRA_DEDO } from '../data/dedos'
import { construirInstrumento, matrizPose, type Material } from './instrumentoGeometry'

const MATERIALES: Record<Material, { color: string; metalness: number; roughness: number; envMapIntensity: number }> = {
  acero: { color: '#c3cad0', metalness: 0.7, roughness: 0.3, envMapIntensity: 1.3 },
  hoja: { color: '#9aa5ae', metalness: 0.9, roughness: 0.18, envMapIntensity: 1.4 },
  oscuro: { color: '#737d86', metalness: 0.55, roughness: 0.5, envMapIntensity: 0.9 },
}

/** Control compartido con la página: apertura (0 a 1) y si se anima sola. */
export interface ControlApertura {
  valor: number
  animar: boolean
}

interface Props {
  ficha: FichaInstrumento
  control: React.RefObject<ControlApertura>
  /** Muestra las partes numeradas. */
  partes: boolean
  parteActiva: number | null
  onParte?: (i: number) => void
  /** Id de la toma cuyos dedos se muestran, o null. */
  toma: string | null
  hoja?: HojaBisturi
}

/**
 * Instrumento 3D generado por código, con sus partes numeradas, los puntos
 * de apoyo de los dedos y la apertura animada.
 */
export default function InstrumentoMesh({ ficha, control, partes, parteActiva, onParte, toma, hoja }: Props) {
  const modelo = useMemo(() => construirInstrumento(ficha.modelo, hoja), [ficha.modelo, hoja])
  useEffect(() => () => modelo.piezas.forEach((p) => p.geometria.dispose()), [modelo])

  // El visor encuadra mirando al centro del objeto: se centra el instrumento
  // en el eje largo para que la cámara lo vea de frente y no de costado.
  const centroX = useMemo(() => {
    let min = Infinity
    let max = -Infinity
    for (const p of modelo.piezas) {
      p.geometria.computeBoundingBox()
      min = Math.min(min, p.geometria.boundingBox!.min.x)
      max = Math.max(max, p.geometria.boundingBox!.max.x)
    }
    return (min + max) / 2
  }, [modelo])

  const grupos = useRef<Record<string, Group | null>>({})
  const matriz = useMemo(() => new Matrix4(), [])
  const reloj = useRef(0)

  useFrame((_, dt) => {
    const c = control.current
    if (!c) return
    // El control es un ref compartido con la página: se actualiza en cada cuadro a propósito.
    if (c.animar && modelo.movimiento) {
      reloj.current += dt
      // eslint-disable-next-line react/immutability
      c.valor = 0.5 - 0.5 * Math.cos(reloj.current * 1.6)
    }
    const poses = modelo.pose(c.valor)
    for (const g of modelo.grupos) {
      const obj = grupos.current[g]
      if (!obj) continue
      obj.matrix.copy(matrizPose(poses[g], matriz))
      obj.matrixWorldNeedsUpdate = true
    }
  })

  const dedos = ficha.tomas.find((t) => t.id === toma)?.dedos ?? []

  return (
    <group rotation={modelo.rotacionBase} position={[-centroX, modelo.elevacion, 0]}>
      {modelo.grupos.map((g) => (
        <group key={g} ref={(o) => { grupos.current[g] = o }} matrixAutoUpdate={false}>
          {modelo.piezas
            .filter((p) => p.grupo === g)
            .map((p) => (
              <mesh key={p.material} geometry={p.geometria}>
                <meshStandardMaterial {...MATERIALES[p.material]} />
              </mesh>
            ))}

          {partes &&
            ficha.partes.map((parte, i) => {
              const ancla = modelo.anclas[parte.ancla]
              if (!ancla || ancla.grupo !== g) return null
              const activa = parteActiva === i
              return (
                <Html key={parte.ancla} position={ancla.pos} center zIndexRange={[20, 0]}>
                  <button
                    type="button"
                    onClick={() => onParte?.(i)}
                    title={parte.nombre}
                    className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold shadow ring-2 select-none ${
                      activa ? 'bg-quirofano-900 text-white ring-white' : 'bg-white text-quirofano-900 ring-quirofano-600'
                    }`}
                  >
                    {i + 1}
                    {activa && <span className="ml-1 font-medium whitespace-nowrap">{parte.nombre}</span>}
                  </button>
                </Html>
              )
            })}

          {dedos.map((d) => {
            const ancla = modelo.anclas[d.ancla]
            if (!ancla || ancla.grupo !== g) return null
            return (
              <group key={`${d.dedo}-${d.ancla}`} position={ancla.pos}>
                <mesh>
                  <sphereGeometry args={[d.dedo === 'palma' ? 4.5 : 2.8, 20, 14]} />
                  <meshStandardMaterial color={COLOR_DEDO[d.dedo]} transparent opacity={0.55} roughness={0.6} />
                </mesh>
                <Html center zIndexRange={[30, 0]}>
                  <span
                    className="pointer-events-none rounded-md px-1.5 py-0.5 text-xs font-bold text-white shadow select-none"
                    style={{ background: COLOR_DEDO[d.dedo] }}
                  >
                    {LETRA_DEDO[d.dedo]}
                  </span>
                </Html>
              </group>
            )
          })}
        </group>
      ))}
    </group>
  )
}
