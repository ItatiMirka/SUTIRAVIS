import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { crearAlfabeto, leerTexto, type Alfabeto, type Foto, type Modelo } from './ocr'
import type { Mensaje } from './lector'

// Corre aparte para que la página no se congele mientras lee.
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href }

const enviar = (m: Mensaje) => self.postMessage(m)

let piezas: Promise<[Modelo, Modelo, Alfabeto]> | null = null

async function descargar(url: string, alRecibir: (bytes: number) => void): Promise<Uint8Array> {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`No se pudo descargar ${url}`)
  const partes: Uint8Array[] = []
  let total = 0
  for (const lector = r.body.getReader(); ;) {
    const { done, value } = await lector.read()
    if (done) break
    partes.push(value)
    total += value.length
    alRecibir(value.length)
  }
  const todo = new Uint8Array(total)
  let i = 0
  for (const p of partes) { todo.set(p, i); i += p.length }
  return todo
}

async function crearModelo(bytes: Uint8Array): Promise<Modelo> {
  const sesion = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] })
  return async (datos, alto, ancho) => {
    const entrada = new ort.Tensor('float32', datos, [1, 3, alto, ancho])
    const salida = (await sesion.run({ [sesion.inputNames[0]]: entrada }))[sesion.outputNames[0]]
    return { datos: salida.data as Float32Array, dims: salida.dims }
  }
}

/** Tamaño de los dos modelos, para la barra de avance. */
const BYTES_MODELOS = 4_745_517 + 10_822_323

async function preparar(base: string): Promise<[Modelo, Modelo, Alfabeto]> {
  let recibido = 0
  const sumar = (n: number) => {
    recibido += n
    enviar({ tipo: 'avance', fase: 'descarga', parte: Math.min(1, recibido / BYTES_MODELOS) })
  }
  const [det, rec, letras] = await Promise.all([
    descargar(`${base}deteccion.onnx`, sumar),
    descargar(`${base}reconocimiento.onnx`, sumar),
    descargar(`${base}caracteres.txt`, () => {}),
  ])
  // De a uno: el motor no admite dos arranques a la vez.
  const detectar = await crearModelo(det)
  const reconocer = await crearModelo(rec)
  return [detectar, reconocer, crearAlfabeto(new TextDecoder().decode(letras))]
}

self.onmessage = async ({ data }: MessageEvent<{ foto: Foto; base: string }>) => {
  try {
    piezas ??= preparar(data.base)
    const [detectar, reconocer, alfabeto] = await piezas
    enviar({ tipo: 'avance', fase: 'lectura', parte: 0 })
    const lineas = await leerTexto(data.foto, detectar, reconocer, alfabeto, (n, total) =>
      enviar({ tipo: 'avance', fase: 'lectura', parte: n / total }))
    enviar({ tipo: 'listo', lineas })
  } catch (e) {
    piezas = null
    enviar({ tipo: 'error', detalle: e instanceof Error ? e.message : String(e) })
  }
}
