import { useCallback, useEffect, useRef, useState } from 'react'

export type EstadoCamara = 'apagada' | 'pidiendo' | 'activa' | 'error'

function textoError(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : ''
  switch (nombre) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'El navegador no dio permiso para usar la cámara. Ábrelo desde el candado de la barra de direcciones, permite la cámara y vuelve a intentar.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No se encontró una cámara en este dispositivo.'
    case 'NotReadableError':
    case 'AbortError':
      return 'La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentar.'
    default:
      return 'No se pudo encender la cámara.'
  }
}

/** Enciende la cámara sin sonido. La imagen no sale del dispositivo. */
export function useCamara() {
  const [estado, setEstado] = useState<EstadoCamara>('apagada')
  const [error, setError] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [camaras, setCamaras] = useState<MediaDeviceInfo[]>([])
  const actual = useRef<MediaStream | null>(null)
  // Cada pedido invalida al anterior: si se apaga mientras se pedía permiso, la cámara no queda encendida.
  const pedido = useRef(0)

  const soltar = () => {
    actual.current?.getTracks().forEach((t) => {
      t.onended = null
      t.stop()
    })
    actual.current = null
  }

  const apagar = useCallback(() => {
    pedido.current++
    soltar()
    setStream(null)
    setEstado('apagada')
  }, [])

  const encender = useCallback(async (id?: string) => {
    const n = ++pedido.current
    soltar()
    setStream(null)
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setEstado('error')
      setError('Este navegador no deja usar la cámara aquí. Abre la web publicada en Chrome, Edge o Safari.')
      return
    }
    setEstado('pidiendo')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }),
        },
      })
      if (n !== pedido.current) {
        s.getTracks().forEach((t) => t.stop())
        return
      }
      actual.current = s
      // La cámara se puede desconectar o el sistema puede quitarla.
      s.getVideoTracks()[0].onended = () => {
        apagar()
        setEstado('error')
        setError('La cámara se desconectó.')
      }
      setStream(s)
      setEstado('activa')
      // Los nombres de las cámaras solo se conocen después de dar permiso.
      const todas = await navigator.mediaDevices.enumerateDevices().catch(() => [])
      setCamaras(todas.filter((d) => d.kind === 'videoinput'))
    } catch (e) {
      if (n !== pedido.current) return
      setEstado('error')
      setError(textoError(e))
    }
  }, [apagar])

  useEffect(
    () => () => {
      pedido.current++
      soltar()
    },
    [],
  )

  return { estado, error, stream, camaras, encender, apagar }
}

/** Mientras `activo`, la pantalla no se apaga (si el navegador lo permite). */
export function usePantallaEncendida(activo: boolean) {
  useEffect(() => {
    if (!activo || !('wakeLock' in navigator)) return
    let bloqueo: WakeLockSentinel | null = null
    let fin = false
    const pedir = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(
        (b) => {
          if (fin) void b.release()
          else bloqueo = b
        },
        () => undefined,
      )
    }
    pedir()
    document.addEventListener('visibilitychange', pedir)
    return () => {
      fin = true
      document.removeEventListener('visibilitychange', pedir)
      void bloqueo?.release()
    }
  }, [activo])
}
