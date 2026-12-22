import { useCallback, useEffect, useRef, useState } from 'react'

/** Momento del video en que se pasó a un paso de la técnica. */
export interface MarcaPaso {
  paso: string
  t: number
}

export interface Grabacion {
  video: Blob
  inicio: Date
  duracionS: number
  marcas: MarcaPaso[]
}

/** El video queda en la memoria del navegador: se corta solo para no agotarla. */
export const MAX_SEGUNDOS = 10 * 60
const FORMATOS = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']

export const puedeGrabar = () => typeof MediaRecorder !== 'undefined'

export function useGrabadora(alTerminar: (g: Grabacion) => void) {
  const [grabando, setGrabando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const grabador = useRef<MediaRecorder | null>(null)
  const t0 = useRef(0)
  const marcas = useRef<MarcaPaso[]>([])
  const terminar = useRef(alTerminar)
  useEffect(() => {
    terminar.current = alTerminar
  })

  const parar = useCallback(() => {
    if (grabador.current?.state === 'recording') grabador.current.stop()
  }, [])

  const empezar = useCallback((stream: MediaStream, paso: string) => {
    setError(null)
    const mimeType = FORMATOS.find((f) => MediaRecorder.isTypeSupported(f))
    const trozos: Blob[] = []
    const inicio = new Date()
    let g: MediaRecorder
    try {
      g = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 })
      g.ondataavailable = (e) => {
        if (e.data.size > 0) trozos.push(e.data)
      }
      g.onstop = () => {
        const duracionS = (performance.now() - t0.current) / 1000
        grabador.current = null
        setGrabando(false)
        if (trozos.length === 0) setError('La grabación quedó vacía. Vuelve a intentar.')
        else terminar.current({ video: new Blob(trozos, { type: g.mimeType || mimeType }), inicio, duracionS, marcas: marcas.current })
      }
      g.start(1000)
    } catch {
      setError('Este navegador no pudo grabar. Puedes grabar con la cámara del celular y abrir ese video aquí.')
      return
    }
    t0.current = performance.now()
    marcas.current = [{ paso, t: 0 }]
    grabador.current = g
    setSegundos(0)
    setGrabando(true)
  }, [])

  /** Anota en qué momento se cambió de paso, para saltar ahí al revisar. */
  const marcar = useCallback((paso: string) => {
    if (grabador.current?.state !== 'recording') return
    const t = (performance.now() - t0.current) / 1000
    const ultima = marcas.current[marcas.current.length - 1]
    // Al saltar varios pasos seguidos solo interesa donde se quedó.
    if (ultima && t - ultima.t < 0.8) marcas.current = [...marcas.current.slice(0, -1), { paso, t: ultima.t }]
    else marcas.current = [...marcas.current, { paso, t }]
  }, [])

  useEffect(() => {
    if (!grabando) return
    const id = setInterval(() => {
      const s = (performance.now() - t0.current) / 1000
      setSegundos(s)
      if (s >= MAX_SEGUNDOS) parar()
    }, 250)
    return () => clearInterval(id)
  }, [grabando, parar])

  useEffect(
    () => () => {
      const g = grabador.current
      if (g) {
        g.onstop = null
        if (g.state !== 'inactive') g.stop()
      }
    },
    [],
  )

  return { grabando, segundos, error, empezar, parar, marcar }
}

export function mmss(t: number): string {
  const s = Math.max(0, Math.floor(t))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
