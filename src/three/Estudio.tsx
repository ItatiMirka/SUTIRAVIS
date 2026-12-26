import { Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { DirectionalLight } from 'three'

/**
 * Luz de estudio para el instrumental. El acero pulido no tiene color propio:
 * se ve por lo que refleja. Por eso el entorno alterna paneles claros con
 * zonas oscuras, y una luz con sombra apoya la pieza sobre la mesa.
 * `radio` es el tamaño de lo que se muestra, en mm.
 */
export default function Estudio({ radio }: { radio: number }) {
  const luz = useRef<DirectionalLight>(null)
  const invalidar = useThree((s) => s.invalidate)
  useEffect(() => {
    const camara = luz.current?.shadow.camera
    if (!camara) return
    camara.left = camara.bottom = -radio
    camara.right = camara.top = radio
    camara.near = 1
    camara.far = radio * 6
    camara.updateProjectionMatrix()
    invalidar()
  }, [radio, invalidar])

  return (
    <>
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={luz}
        castShadow
        position={[radio * 0.7, radio * 2.4, radio * 0.9]}
        intensity={1.7}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={radio * 0.0012}
        shadow-radius={5}
      />

      <Environment resolution={512} frames={1}>
        <color attach="background" args={['#3f4a50']} />
        {/* Techo: paneles separados por franjas oscuras, que dibujan bandas sobre el metal. */}
        <Lightformer form="rect" intensity={1.5} position={[0, 9, -6.5]} rotation-x={Math.PI / 2} scale={[22, 3.4, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[-3, 9, -1]} rotation-x={Math.PI / 2} rotation-z={0.35} scale={[20, 2.2, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[3, 9, 3.6]} rotation-x={Math.PI / 2} rotation-z={0.35} scale={[20, 2.4, 1]} />
        {/* Tiras de frente y de los lados: el filo de luz de los cantos. */}
        <Lightformer form="rect" intensity={4.5} position={[0, 6, 8]} scale={[18, 0.8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} position={[-9, 3, 2]} scale={[1.6, 9, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} position={[9, 3, -2]} scale={[1.6, 9, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.8} position={[0, 2.5, -10]} scale={[20, 2.5, 1]} target={[0, 0, 0]} />
        {/* La mesa, clara, se refleja en la cara de abajo. */}
        <Lightformer form="rect" intensity={0.55} color="#dfe8e5" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[24, 24, 1]} />
      </Environment>

      {/* Mesa invisible que solo recibe la sombra. */}
      <mesh receiveShadow renderOrder={-1} rotation-x={-Math.PI / 2} position={[0, -0.03, 0]}>
        <planeGeometry args={[radio * 8, radio * 8]} />
        <shadowMaterial transparent depthWrite={false} opacity={0.34} color="#12302c" />
      </mesh>
    </>
  )
}
