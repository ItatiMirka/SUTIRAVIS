import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { animacion as obtenerAnimacion } from '../nudos/guiones'
import { camara, Luces } from './ReproductorNudo'
import SuturaEscena, { type Reloj } from './SuturaEscena'

interface Props {
  tecnica: string
  nombre: string
  iPaso: number
  velocidad: number
  reproduciendo: boolean
  /** Como en un espejo, para quien sutura con la mano izquierda. */
  invertida: boolean
}

/** Repite en bucle un solo paso de la animación, para practicar con las manos ocupadas. */
export default function ReproductorPaso({ tecnica, nombre, iPaso, velocidad, reproduciendo, invertida }: Props) {
  const a = useMemo(() => obtenerAnimacion(tecnica), [tecnica])
  const paso = a.pasos[Math.min(iPaso, a.pasos.length - 1)]
  const reloj = useRef<Reloj>({ t: paso.inicio, reproduciendo: false, velocidad })
  const pausaFinal = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    reloj.current = { t: paso.inicio + 1e-3, reproduciendo, velocidad }
    return () => {
      clearTimeout(pausaFinal.current)
      pausaFinal.current = undefined
    }
    // La velocidad y la pausa se cambian abajo sin volver al principio del paso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso])
  useEffect(() => {
    reloj.current.velocidad = velocidad
    if (pausaFinal.current === undefined) reloj.current.reproduciendo = reproduciendo
  }, [velocidad, reproduciendo])

  const quiere = useRef(reproduciendo)
  useEffect(() => {
    quiere.current = reproduciendo
  }, [reproduciendo])

  const alTiempo = useCallback(
    (t: number) => {
      if (t < paso.fin - 0.05 || pausaFinal.current !== undefined || !quiere.current) return
      // Se detiene un momento en el resultado del paso y lo repite.
      reloj.current.t = paso.fin - 1e-3
      reloj.current.reproduciendo = false
      pausaFinal.current = setTimeout(() => {
        pausaFinal.current = undefined
        reloj.current.t = paso.inicio + 1e-3
        reloj.current.reproduciendo = quiere.current
      }, 900)
    },
    [paso],
  )

  const c0 = camara('cirujano', a.herida)
  return (
    <div className="h-full w-full" style={invertida ? { transform: 'scaleX(-1)' } : undefined}>
      <Canvas aria-label={`Animación 3D: ${nombre}`} role="img" dpr={[1, 1.5]} shadows camera={{ position: c0.pos.toArray(), fov: 35, near: 0.5, far: 2000 }} gl={{ antialias: true }}>
        <Luces />
        {/* Invertida no lleva marcas: sus textos se leerían al revés. */}
        <SuturaEscena animacion={a} reloj={reloj} vista={{ transparente: false, corte: false, marcas: !invertida }} onTiempo={alTiempo} />
        <OrbitControls makeDefault enableDamping enableRotate={!invertida} target={c0.mira.toArray()} minDistance={8} maxDistance={260} />
      </Canvas>
    </div>
  )
}
