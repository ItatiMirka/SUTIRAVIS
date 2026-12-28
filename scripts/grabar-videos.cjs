#!/usr/bin/env node
/**
 * Graba los videos MP4 de las animaciones de nudos y suturas.
 *
 * Necesita la web construida y servida (por ejemplo `npm run build` y luego
 * `npx vite preview --port 4173`), Playwright con Chromium y ffmpeg.
 *
 *   node scripts/grabar-videos.cjs [id ...] [--fps=24] [--url=http://localhost:4173]
 *
 * Abre /nudos-y-suturas/grabar?tecnica=<id>, pide cada cuadro con
 * window.grabacion.cuadro(t) (JPEG de 1280 × 720 con los rótulos) y se los pasa
 * a ffmpeg. Los videos quedan en public/videos/<id>.mp4.
 */
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const args = process.argv.slice(2)
const opcion = (nombre, porDefecto) => {
  const a = args.find((x) => x.startsWith(`--${nombre}=`))
  return a ? a.split('=')[1] : porDefecto
}
const FPS = Number(opcion('fps', 24))
const URL_BASE = opcion('url', 'http://localhost:4173')
const TODAS = [
  'nudo-instrumental',
  'nudo-cirujano',
  'punto-simple',
  'continua-simple',
  'colchonero-vertical',
  'colchonero-horizontal',
  'continua-bloqueada',
  'intradermica',
  'nudo-corredizo',
  'nudo-abuela',
  'dermico-invertido',
  'colchonero-semienterrado',
  'colchonero-continuo',
  'lejos-cerca-cerca-lejos',
  'ocho-alveolo',
  'suspensorio',
  'lembert',
  'bolsa-tabaco',
  'mano-dos-manos',
  'mano-una-mano',
  'mano-cirujano',
  'nudo-monofilamento',
  'nudo-final-asa',
  'allgower-donati',
  'punto-esquina',
  'colchonero-interno',
  'interdental',
  'cushing',
  'connell',
  'halsted',
  'continua-aponeurosis',
  'kessler-modificado',
  'mano-una-izquierda',
  'mano-ligadura-pinza',
  'mano-profundidad',
  'punto-cruzado',
  'colchonero-capitones',
  'fijacion-drenaje',
  'interdental-ocho',
  'gambee',
  'lembert-continua',
  'punto-hepatico',
  'smead-jones',
  'epitendinosa',
  'anastomosis-vascular',
  'nudo-aberdeen',
  'nudo-intracorporeo',
  'mano-continuidad',
]
const ids = args.filter((a) => !a.startsWith('--'))
const DESTINO = path.join(__dirname, '..', 'public', 'videos')

async function grabar(navegador, id) {
  const pagina = await navegador.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  await pagina.goto(`${URL_BASE}/nudos-y-suturas/grabar?tecnica=${id}`)
  await pagina.waitForFunction(() => window.grabacion, null, { timeout: 60000 })
  const duracion = await pagina.evaluate(() => window.grabacion.duracion)
  // Un segundo quieto al final, con el resultado.
  const cuadros = Math.ceil((duracion + 1) * FPS)
  const salida = path.join(DESTINO, `${id}.mp4`)
  const ffmpeg = spawn(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-vf', 'hqdn3d=1.5:1.5:4:4', '-crf', '32', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', salida],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const terminado = new Promise((ok, mal) => ffmpeg.on('close', (c) => (c === 0 ? ok() : mal(new Error(`ffmpeg salió con ${c}`)))))
  const inicio = Date.now()
  for (let i = 0; i < cuadros; i++) {
    const t = Math.min(i / FPS, duracion)
    const url = await pagina.evaluate((t) => window.grabacion.cuadro(t), t)
    const ok = ffmpeg.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
    if (!ok) await new Promise((r) => ffmpeg.stdin.once('drain', r))
    if (i % (FPS * 10) === 0) {
      const s = (Date.now() - inicio) / 1000
      console.log(`${id}: cuadro ${i}/${cuadros} (${s.toFixed(0)} s)`)
    }
  }
  ffmpeg.stdin.end()
  await terminado
  await pagina.close()
  console.log(`${id}: listo, ${salida}`)
}

;(async () => {
  fs.mkdirSync(DESTINO, { recursive: true })
  const navegador = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    for (const id of ids.length ? ids : TODAS) await grabar(navegador, id)
  } finally {
    await navegador.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
