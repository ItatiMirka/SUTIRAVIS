import { Canvas, useThree } from '@react-three/fiber'
import { Bounds, Environment, Grid, Lightformer, OrbitControls } from '@react-three/drei'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import Estudio from './Estudio'

/** ¿El navegador puede dibujar 3D? Si no, se muestra un aviso en lugar del visor. */
function soportaWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

interface Props {
  children: ReactNode
  /** Texto para lectores de pantalla. */
  etiqueta: string
  /** Muestra una cuadrícula de 1 mm con líneas fuertes cada 10 mm. */
  cuadricula?: boolean
  /** Espacio alrededor del objeto al encuadrarlo (1 = justo). */
  margen?: number
  /** Distancia máxima de la cámara, en mm (los instrumentos miden 12 a 18 cm). */
  distanciaMax?: number
  /** Desde dónde mira la cámara al empezar (la distancia la ajusta el encuadre). */
  camara?: [number, number, number]
  /** Luz de estudio con sombras, para metal. Es el tamaño de la pieza en mm. */
  estudio?: number
}

/** Luz pareja para agujas, hilos y tejidos. */
function LuzGeneral() {
  return (
    <>
      <color attach="background" args={['#eef3f1']} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 20, 10]} intensity={1.6} />

      {/* Reflejos de estudio generados en el navegador (sin descargar imágenes). */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={1.5} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, 4]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[-8, 2, -4]} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[8, 2, -4]} scale={[6, 6, 1]} />
        <Lightformer form="ring" intensity={0.8} position={[0, -6, 0]} scale={8} />
      </Environment>
    </>
  )
}

/**
 * Encuadra el objeto. Con `ajustarAncho`, un visor poco apaisado deja más
 * espacio, para que un instrumento largo no se corte a los costados.
 */
function Encuadre({ children, margen, ajustarAncho }: { children: ReactNode; margen: number; ajustarAncho: boolean }) {
  const proporcion = useThree((s) => s.size.width / s.size.height)
  const minimo = ajustarAncho ? 1.18 / Math.max(1, proporcion) : 0
  return <Bounds fit clip observe margin={Math.max(margen, minimo)}>{children}</Bounds>
}

/**
 * Visor 3D genérico: luz de estudio, cámara orbital (girar con un dedo,
 * acercar con dos) y encuadre automático del objeto. Las unidades son mm.
 * Lo reutilizan las agujas, el instrumental y las animaciones de nudos.
 */
export default function Viewer3D({ children, etiqueta, cuadricula = true, margen = 1.25, distanciaMax = 150, camara = [0, 18, 30], estudio }: Props) {
  const webgl = useMemo(() => soportaWebGL(), [])

  if (!webgl) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-acero">
        Este dispositivo no puede mostrar 3D. Más adelante aquí verás imágenes o un video de la pieza.
      </div>
    )
  }

  return (
    <Canvas
      aria-label={etiqueta}
      role="img"
      dpr={[1, 2]}
      camera={{ position: camara, fov: 35, near: 0.1, far: Math.max(1000, distanciaMax * 4) }}
      gl={{ antialias: true }}
      shadows={estudio ? 'soft' : false}
    >
      {estudio ? <Estudio radio={estudio} /> : <LuzGeneral />}

      <Encuadre margen={margen} ajustarAncho={!!estudio}>{children}</Encuadre>

      {cuadricula && (
        <Grid
          position={[0, -0.01, 0]}
          args={[60, 60]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#c7d6d1"
          sectionSize={10}
          sectionThickness={1}
          sectionColor="#8fb3a8"
          fadeDistance={Math.max(80, distanciaMax * 0.8)}
          infiniteGrid
        />
      )}

      <OrbitControls makeDefault enableDamping minDistance={3} maxDistance={distanciaMax} />
    </Canvas>
  )
}
