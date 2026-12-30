/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dimensiones, MAX_MB, motivoDeFallo, revisarFoto } from './archivo'

const jpg = readFileSync('public/ejemplo-medicion.jpg')

function png(ancho: number, alto: number) {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer)
  v.setUint32(16, ancho)
  v.setUint32(20, alto)
  return b
}

function webp(tipo: string, cuerpo: number[]) {
  return new Uint8Array([...Buffer.from(`RIFF\0\0\0\0WEBP${tipo}`), 0, 0, 0, 0, ...cuerpo, ...new Array(20).fill(0)])
}

const heic = new Uint8Array([0, 0, 0, 0x24, ...Buffer.from('ftypheic'), ...new Array(30).fill(0)])

describe('dimensiones', () => {
  it('lee el tamaño de un JPEG real', () => {
    expect(dimensiones(jpg)).toEqual({ ancho: 2000, alto: 1500 })
  })
  it('lee el tamaño de un PNG', () => {
    expect(dimensiones(png(30000, 20000))).toEqual({ ancho: 30000, alto: 20000 })
  })
  it('lee el tamaño de los tres tipos de WebP', () => {
    // 800 × 598 en cada variante
    expect(dimensiones(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x20, 0x03, 0x56, 0x02]))).toEqual({ ancho: 800, alto: 598 })
    const n = (800 - 1) | ((598 - 1) << 14)
    expect(dimensiones(webp('VP8L', [0x2f, n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]))).toEqual({ ancho: 800, alto: 598 })
    expect(dimensiones(webp('VP8X', [0, 0, 0, 0, 0x1f, 0x03, 0, 0x55, 0x02, 0]))).toEqual({ ancho: 800, alto: 598 })
  })
  it('no inventa un tamaño si el archivo está cortado o no es una foto', () => {
    expect(dimensiones(jpg.subarray(0, 20))).toBeNull()
    expect(dimensiones(png(10, 10).subarray(0, 18))).toBeNull()
    expect(dimensiones(new Uint8Array())).toBeNull()
    expect(dimensiones(Buffer.from('hola, no soy una foto'))).toBeNull()
  })
})

describe('revisarFoto', () => {
  it('deja pasar una foto normal', async () => {
    expect(await revisarFoto(new Blob([jpg]))).toBeNull()
  })
  it('deja pasar la foto de un celular de 108 megapíxeles', async () => {
    expect(await revisarFoto(new Blob([png(12000, 9000)]))).toBeNull()
  })
  it('rechaza un archivo demasiado pesado', async () => {
    expect(await revisarFoto(new Blob([jpg, new Uint8Array(MAX_MB * 1024 * 1024)]))).toBe('pesada')
  })
  it('rechaza una imagen liviana que al abrirse ocuparía demasiada memoria', async () => {
    expect(await revisarFoto(new Blob([png(30000, 30000)]))).toBe('gigante')
  })
})

describe('motivoDeFallo', () => {
  it('distingue una foto dañada, un archivo que no es foto y una HEIC', async () => {
    expect(await motivoDeFallo(new Blob([jpg.subarray(0, 300)]))).toBe('danada')
    expect(await motivoDeFallo(new Blob([]))).toBe('danada')
    expect(await motivoDeFallo(new Blob(['%PDF-1.4 documento']))).toBe('no-es-foto')
    expect(await motivoDeFallo(new Blob([heic]))).toBe('heic')
  })
  it('trata como dañado un archivo que ya no se puede leer', async () => {
    const roto = { size: 10, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('NotReadableError')) }) } as unknown as Blob
    expect(await revisarFoto(roto)).toBeNull()
    expect(await motivoDeFallo(roto)).toBe('danada')
  })
})
