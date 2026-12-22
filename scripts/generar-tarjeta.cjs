// Genera public/tarjeta-suturavis.pdf a partir de la página /nudos-y-suturas/marcador,
// para que la hoja impresa y la que reconoce el detector salgan del mismo dibujo.
//
//   npm run build && npx vite preview --port 4173
//   node scripts/generar-tarjeta.cjs http://localhost:4173
//
// Necesita Playwright con Chromium (no es dependencia del proyecto).
const path = require('node:path')
const { chromium } = require('playwright')

async function main() {
  const base = process.argv[2] ?? 'http://localhost:4173'
  const navegador = await chromium.launch()
  const pagina = await navegador.newPage()
  await pagina.goto(`${base}/nudos-y-suturas/marcador`)
  const svg = await pagina.locator('svg[aria-label^="Hoja con dos tarjetas"]').evaluate((e) => {
    e.removeAttribute('class')
    return e.outerHTML
  })
  await pagina.setContent(
    `<!doctype html><title>Tarjeta de medición SUTURAVIS</title><style>body{margin:0;padding-top:20mm;display:flex;justify-content:center}</style>${svg}`,
  )
  // Carta (216 × 279 mm): también entra entera en A4 si se imprime al 100 %.
  await pagina.pdf({ path: path.join(__dirname, '../public/tarjeta-suturavis.pdf'), format: 'Letter', printBackground: true })
  await navegador.close()
}

main()
