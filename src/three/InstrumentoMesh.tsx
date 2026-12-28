import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import { Matrix4, Vector3, type Group, type MeshStandardMaterialParameters } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import type { FichaInstrumento, HojaBisturi } from '../content/schema'
import { COLOR_DEDO, LETRA_DEDO } from '../data/dedos'
import { construirInstrumento, matrizPose, type Material } from './instrumentoGeometry'

const MATERIALES: Record<Material, MeshStandardMaterialParameters> = {
  acero: { color: '#ccd2d6', metalness: 1, roughness: 0.3, envMapIntensity: 1.05 },
  hoja: { color: '#c2cad0', metalness: 1, roughness: 0.16, envMapIntensity: 1.15 },
  filo: { color: '#dde2e5', metalness: 1, roughness: 0.2, envMapIntensity: 1.2 },
  oscuro: { color: '#6f7a82', metalness: 0.9, roughness: 0.5, envMapIntensity: 0.8 },
  espejo: { color: '#f4f9fc', metalness: 1, roughness: 0.02, envMapIntensity: 1.5 },
  goma: { color: '#3d6f8e', metalness: 0, roughness: 0.75, envMapIntensity: 0.6 },
  plastico: { color: '#2f9e44', metalness: 0, roughness: 0.4, envMapIntensity: 0.8 },
  vidrio: { color: '#d8ecf5', metalness: 0, roughness: 0.08, envMapIntensity: 1.2, transparent: true, opacity: 0.4, depthWrite: false },
  negro: { color: '#23282d', metalness: 0, roughness: 0.42, envMapIntensity: 0.7 },
  silicona: { color: '#eef1ee', metalness: 0, roughness: 0.38, envMapIntensity: 0.6 },
  pvc: { color: '#d3e2e6', metalness: 0, roughness: 0.16, envMapIntensity: 1.1, transparent: true, opacity: 0.72 },
  globo: { color: '#8fc4dd', metalness: 0, roughness: 0.12, envMapIntensity: 1.2, transparent: true, opacity: 0.55, depthWrite: false },
  latex: { color: '#d9a05b', metalness: 0, roughness: 0.36, envMapIntensity: 0.6 },
  dorado: { color: '#d8b25a', metalness: 1, roughness: 0.28, envMapIntensity: 1.1 },
  azul: { color: '#2f6fc4', metalness: 0, roughness: 0.4, envMapIntensity: 0.7 },
  amarillo: { color: '#f2c230', metalness: 0, roughness: 0.4, envMapIntensity: 0.7 },
  luz: { color: '#fffbe8', emissive: '#fff2bd', emissiveIntensity: 1.2, metalness: 0, roughness: 0.3 },
}

/**
 * Acabado satinado: rayas finísimas a lo largo de la pieza que varían un poco
 * el brillo, como el cepillado del acero quirúrgico. Se calculan en el
 * dibujo, sin imágenes.
 */
export function satinar(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPieza;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPieza = position;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vPieza;
float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y);
}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
float cepillado = ruido(vec2(vPieza.x * 0.9, (vPieza.y + vPieza.z * 1.7) * 16.0)) - 0.5;
// De lejos las rayas son más finas que un píxel: se apagan para que no titilen.
cepillado *= 1.0 - smoothstep(0.02, 0.09, length(fwidth(vPieza)));
roughnessFactor = clamp(roughnessFactor + cepillado * 0.16, 0.04, 1.0);
diffuseColor.rgb *= 1.0 + cepillado * 0.08;`)
}
const SATINADOS: Partial<Record<Material, true>> = { acero: true, hoja: true, filo: true }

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
  /** Ancla a la que se acerca la cámara, o null para ver el instrumento entero. */
  cerca?: string | null
}

/**
 * Instrumento 3D generado por código, con sus partes numeradas, los puntos
 * de apoyo de los dedos y la apertura animada.
 */
export default function InstrumentoMesh({ ficha, control, partes, parteActiva, onParte, toma, hoja, cerca = null }: Props) {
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

  // Acerca la cámara a la punta de trabajo, sin cambiar desde dónde se mira;
  // al volver, la deja donde estaba.
  const camara = useThree((s) => s.camera)
  const orbita = useThree((s) => s.controls) as { target: Vector3; update: () => void } | null
  const vistaPrevia = useRef<{ posicion: Vector3; centro: Vector3 } | null>(null)
  useEffect(() => {
    const ancla = cerca ? modelo.anclas[cerca] : undefined
    const grupo = ancla && grupos.current[ancla.grupo]
    if (ancla && grupo && orbita) {
      grupo.updateWorldMatrix(true, false)
      const punto = new Vector3(...ancla.pos).applyMatrix4(grupo.matrixWorld)
      vistaPrevia.current ??= { posicion: camara.position.clone(), centro: orbita.target.clone() }
      const mirada = camara.position.clone().sub(orbita.target).normalize()
      orbita.target.copy(punto)
      camara.position.copy(punto).addScaledVector(mirada, Math.min(60, ficha.modelo.largoMm * 0.35))
      orbita.update()
    } else if (!cerca && orbita && vistaPrevia.current) {
      camara.position.copy(vistaPrevia.current.posicion)
      orbita.target.copy(vistaPrevia.current.centro)
      orbita.update()
      vistaPrevia.current = null
    }
  }, [cerca, modelo, orbita, camara, ficha.modelo.largoMm])

  // En los instrumentos muy pequeños (limas), los dedos se dibujan más chicos.
  const escalaDedo = Math.min(1, ficha.modelo.largoMm / 90)
  const dedos = ficha.tomas.find((t) => t.id === toma)?.dedos ?? []

  return (
    <group rotation={modelo.rotacionBase} position={[-centroX, modelo.elevacion, 0]}>
      {modelo.grupos.map((g) => (
        <group key={g} ref={(o) => { grupos.current[g] = o }} matrixAutoUpdate={false}>
          {modelo.piezas
            .filter((p) => p.grupo === g)
            .map((p) => (
              <mesh key={p.material} geometry={p.geometria} castShadow={p.material !== 'vidrio'} receiveShadow>
                <meshStandardMaterial {...MATERIALES[p.material]} {...(SATINADOS[p.material] && { onBeforeCompile: satinar })} />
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
                  <sphereGeometry args={[(d.dedo === 'palma' ? 4.5 : 2.8) * escalaDedo, 20, 14]} />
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
