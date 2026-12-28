import { useEffect, useState } from 'react'

/** Solo voces instaladas en el dispositivo: las de internet mandarían el texto afuera. */
const buscarVoz = () => {
  if (!('speechSynthesis' in window)) return null
  const es = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('es'))
  return es.find((v) => !v.lang.toLowerCase().endsWith('es-es')) ?? es[0] ?? null
}

/** La voz en español del dispositivo, o null si no tiene. */
export function useVoz(): SpeechSynthesisVoice | null {
  const [voz, setVoz] = useState(buscarVoz)
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    // En varios navegadores la lista de voces llega un momento después.
    const actualizar = () => setVoz(buscarVoz())
    speechSynthesis.addEventListener?.('voiceschanged', actualizar)
    return () => {
      speechSynthesis.removeEventListener?.('voiceschanged', actualizar)
      speechSynthesis.cancel()
    }
  }, [])
  return voz
}

export function decir(texto: string, voz: SpeechSynthesisVoice) {
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(texto)
  u.voice = voz
  u.lang = voz.lang
  speechSynthesis.speak(u)
}
