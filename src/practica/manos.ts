import type { HandLandmarker } from '@mediapipe/tasks-vision'
import cargadorUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import { useEffect, useState } from 'react'

export type Encuadre = 'cargando' | 'error' | 'sin-manos' | 'una' | 'cortada' | 'bien'

export const TEXTO_ENCUADRE: Record<Encuadre, string> = {
  cargando: 'Cargando el detector de manos…',
  error: 'No se pudo cargar el detector de manos. Puedes practicar igual.',
  'sin-manos': 'No se ven las manos',
  una: 'Se ve una sola mano',
  cortada: 'Una mano se sale de la imagen',
  bien: 'Se ven las dos manos',
}

/** Qué tan cerca del borde se considera que la mano se sale (fracción de la imagen). */
const BORDE = 0.02

export function juzgarEncuadre(manos: { x: number; y: number }[][]): Encuadre {
  if (manos.length === 0) return 'sin-manos'
  const fuera = manos.some((m) => m.some((p) => p.x < BORDE || p.x > 1 - BORDE || p.y < BORDE || p.y > 1 - BORDE))
  if (fuera) return 'cortada'
  return manos.length === 1 ? 'una' : 'bien'
}

let detector: Promise<HandLandmarker> | null = null

/** El detector pesa unos 20 MB: se descarga una vez, solo si se pide, y corre en el dispositivo. */
function cargarDetector(): Promise<HandLandmarker> {
  detector ??= import('@mediapipe/tasks-vision')
    .then(({ HandLandmarker }) =>
      HandLandmarker.createFromOptions(
        { wasmLoaderPath: cargadorUrl, wasmBinaryPath: wasmUrl },
        {
          baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}modelos/hand_landmarker.task` },
          runningMode: 'VIDEO',
          numHands: 2,
        },
      ),
    )
    .catch((e) => {
      detector = null
      throw e
    })
  return detector
}

/** Dice si las manos entran en la imagen. No guarda ni envía sus posiciones. */
export function useEncuadre(video: HTMLVideoElement | null, activo: boolean): Encuadre | null {
  const [encuadre, setEncuadre] = useState<Encuadre>('cargando')
  useEffect(() => {
    if (!activo || !video) return
    let fin = false
    let espera: ReturnType<typeof setTimeout>
    cargarDetector().then(
      (d) => {
        const mirar = () => {
          if (fin) return
          if (video.readyState >= 2 && video.videoWidth > 0) {
            try {
              setEncuadre(juzgarEncuadre(d.detectForVideo(video, performance.now()).landmarks))
            } catch {
              setEncuadre('error')
              return
            }
          }
          // Cuatro veces por segundo alcanza para el encuadre y no frena la grabación.
          espera = setTimeout(mirar, 250)
        }
        mirar()
      },
      () => {
        if (!fin) setEncuadre('error')
      },
    )
    return () => {
      fin = true
      clearTimeout(espera)
      setEncuadre('cargando')
    }
  }, [video, activo])
  return activo ? encuadre : null
}
