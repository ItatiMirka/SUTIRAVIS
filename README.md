# SUTURAVIS

Web educativa en español para estudiantes de toda el área de salud: agujas, hilos,
instrumental, nudos y suturas en 3D, que se pueden girar y recorrer paso a paso.
Funciona en el navegador del celular o la laptop, sin instalar nada.

## Estado: fases 5 y 6 (práctica con cámara y progreso)

- **Tipos de agujas** (`/agujas`): 21 fichas en cuatro grupos (forma, punta, cuerpo y unión con el hilo),
  cada una con su aguja en 3D, usos, cuidados y fuentes. Las fichas están en `src/content/agujas.json`
  y las fuentes en `src/content/fuentes.json`; las pruebas exigen que cada fuente citada exista.
- **Generador de agujas** (`src/three/needleGeometry.ts` y `src/three/arco.ts`): 7 formas (recta,
  semicurva, 1/4, 3/8, 1/2, 5/8 y curva compuesta), 7 puntas (cónica, roma, cortante convencional,
  cortante reversa, cónico-cortante, espatulada y diamante), 3 cuerpos (redondo, aplanado, triangular)
  y 4 uniones (engarzada, liberación controlada, ojo cerrado y ojo francés). El largo es el que indica
  el envase, medido sobre la curva.
- **Leer el envase** (`/agujas/envases`): 8 fotos reales de envases con números sobre cada dato, una lupa
  y un enlace para ver en 3D la aguja leída. Los datos están en `src/content/envases.json`.
- **Hilos** (`/hilos`): 12 fichas de materiales (8 absorbibles y 4 no absorbibles) con composición, estructura,
  tiempos de resistencia y absorción, reacción, nudo, memoria, usos y fuentes (`src/content/hilos.json`).
  Cada hilo se ve ampliado en 3D: monofilamento, trenzado o torcido, generados por código
  (`src/three/hiloGeometry.ts`). Una línea de tiempo muestra cuánto sostiene cada hilo.
- **Comparar hilos** (`/hilos/comparar?h=a,b,c`): 2 o 3 hilos lado a lado, en 3D, en la línea de tiempo y en una tabla.
- **Evaluador** (`/evaluador`): zona u órgano, plano, estado y tensión. Un motor de reglas
  (`src/evaluador/motor.ts`) parte de 24 escenarios y aplica 6 reglas que descartan, advierten o agregan avisos;
  no hay puntajes. Cada opción trae calibre, técnica, aguja (con enlace al 3D), motivo y fuentes, y cada resultado
  muestra el aviso de uso educativo. Datos en `src/content/evaluador.json`.
- **Reglas y casos de prueba** (`/evaluador/reglas`): las reglas con sus fuentes y 31 casos con el resultado esperado
  (`src/content/evaluador-casos.json`). Las pruebas automáticas los corren en cada cambio.
- **Instrumental** (`/instrumental`): 172 instrumentos: la caja básica, cirugía general, odontología y cirugía
  bucal, ginecología, traumatología, neurocirugía, oftalmología, otorrinolaringología, tórax y vascular, plástica,
  laparoscopia, urología y vía aérea. La lista se ve por categoría
  (lo que hace cada uno) o por especialidad; una especialidad con muchos instrumentos se divide por categoría. Cada uno
  en 3D con sus partes numeradas, la apertura animada (o el montaje de la hoja, o el émbolo de la jeringa), un botón
  para ver la punta de cerca y los puntos donde va cada dedo en cada forma de tomarlo. Cada ficha admite una foto real
  de Wikimedia Commons, con su atribución, al lado del 3D. Fichas en `src/content/instrumentos.json`.
- **Generador de instrumental** (`src/three/instrumentoGeometry.ts`): veinticinco familias construidas por código a partir de
  medidas. Las dentales (con mango, fórceps, jeringa, cánula, bloque de goma) están en `src/three/instrumentoDental.ts`, las de otras
  especialidades (espéculos, tipo pistola, fórceps obstétrico, separadores de marco) en `src/three/instrumentoEspecial.ts`,
  las laparoscópicas y ópticas en `src/three/instrumentoEndoscopico.ts`, las sondas, la vía aérea y los aparatos en
  `src/three/instrumentoAparatos.ts`, los tubos y drenajes en `src/three/instrumentoTubos.ts`, las
  piezas de forma propia en `src/three/instrumentoVarios.ts` y las piezas básicas en `src/three/instrumentoPiezas.ts`. No se descarga ningún modelo. La luz de
  estudio con sombras está en `src/three/Estudio.tsx`. Las pruebas exigen que cada parte
  y cada dedo de la ficha señalen un punto que existe en el 3D.
- **Reconócelo** (`/instrumental/reconocer`): rondas de 10 instrumentos en 3D, con cuatro nombres para elegir, de toda
  la biblioteca o de una especialidad.
- **Mi progreso** (`/progreso`): aciertos por ronda y por grupo, confusiones más frecuentes e historial de quizzes y
  prácticas. No hay cuentas: todo queda en el navegador del estudiante (`localStorage`, clave `suturavis:progreso`) y
  se puede borrar desde la misma página. Los datos se validan con Zod (`src/progreso/registros.ts`); la práctica con
  cámara guarda su resumen con `registrarPractica()` (`src/progreso/almacen.ts`), sin video ni fotos.
- **Nudos y suturas** (`/nudos-y-suturas`): 48 técnicas animadas (8 nudos con portaagujas o pinzas, contando el de abuela como error
  para reconocer; 7 nudos a mano; 16 suturas de piel; 4 de boca y encía; 7 de intestino; 2 de hígado y vasos; 4 de
  aponeurosis y tendón), paso a paso, con velocidad, cuadro a cuadro y cámara
  libre. Se generan por código en `src/nudos/`: `motor.ts` (la aguja sigue su curva), `anudar.ts` (cada lazada con su
  sentido real), `tejido.ts` (capas, eversión, inversión y fruncido) y `guiones.ts` (una función por técnica). Los nudos a mano están en
  `manual.ts` (coreografía de las dos manos y del cordón) y `mano.ts` (mano articulada: gestos y puntos de contacto); el
  modelo de la mano, `src/assets/mano.glb`, es de `@webxr-input-profiles/assets` (MIT, © 2019 Amazon). Las fichas
  están en `src/content/tecnicas.json`. Las pruebas miden ángulos, distancias y alternancia de lazadas. Los videos MP4
  no se ofrecen en la web: se grabarán con `scripts/grabar-videos.cjs` cuando el catálogo esté completo y revisado.
- **Practicar con cámara** (`/nudos-y-suturas/practicar`): la animación 3D, repitiendo un paso en bucle, al lado de la
  cámara. Se puede grabar (o abrir un video propio) y evaluarse con una rúbrica por técnica (`src/content/rubrica.json`);
  cada criterio salta al momento del video en que se hizo ese paso. Detector de manos opcional (MediaPipe) que avisa si se
  salen de la imagen. El video nunca sale del dispositivo.
- **Medir con foto** (`/nudos-y-suturas/medir`): separación entre puntos, distancia al borde y alineación en punto simple y
  continua simple. Una tarjeta impresa (`/nudos-y-suturas/marcador`, `public/tarjeta-suturavis.pdf`) da la escala y corrige
  la perspectiva; la web propone las puntadas y la persona las corrige. Si la foto no sirve, dice por qué en vez de medir.
  Todo el cálculo está en `src/medicion/`, en TypeScript, sin OpenCV.
- **Foto contra regla** (`/nudos-y-suturas/validacion`): registro de suturas de prueba para comparar la medición con la regla
  (meta: 20). Mientras no esté validada, la web muestra medidas y ningún puntaje.
- Las 48 técnicas de nudos y suturas están revisadas y firmadas por Dra.ItaLab (2026-12-31). El resto del contenido
  clínico sigue como `borrador` hasta que la revisora lo firme.

### Privacidad y términos de uso

Páginas `/privacidad` y `/terminos`, enlazadas en el pie. El correo de contacto y la fecha están en `src/data/legal.ts`.
La política describe lo que hace el código: si un cambio guarda algo nuevo, envía datos o carga recursos de otro sitio,
hay que actualizar el texto y la fecha en el mismo cambio.

### Deja tus comentarios

Página `/comentarios`, enlazada en la portada y en el pie. No hay servidor: el formulario (`src/comentarios/mensaje.ts`)
prepara un correo para `CORREO_CONTACTO` y lo envía la propia persona desde su correo o desde Gmail. El enlace del pie
agrega `?desde=` con la página que se estaba viendo.

### Leer un envase con foto

- Página: `/agujas/envases/foto`. La foto se lee en el navegador, sin servidor ni claves, y no sale del dispositivo.
- `src/envase/ocr.ts` encuentra y endereza los renglones; `lector.worker.ts` corre los modelos (en
  `public/modelos/lectura/`, unos 15 MB, se descargan al leer la primera foto); `interpretar.ts` convierte el texto en datos.
- Las marcas y materiales que reconoce están en `src/content/lexico-envases.json`. Para sumar una marca, agrega su
  nombre en mayúsculas y sin tildes y el id de su ficha de `hilos.json`.
- No lee dibujos ni símbolos: la punta se elige a mano cuando el envase no la dice con palabras.

### Fotos de envases

Las fotos vienen de Wikimedia Commons, con licencias libres (CC0, dominio público, CC BY 4.0 y
CC BY-SA 4.0). La web las carga desde Commons (`Special:FilePath`), no se copian al repositorio, y
cada foto muestra su autoría y licencia. Los números se dibujan encima, sin modificar la foto.
Para agregar un envase: buscar una foto con licencia libre en Commons, anotar ancho y alto del
original y ubicar cada dato en porcentaje del ancho y del alto.

## Tecnologías

React + TypeScript + Vite, Tailwind CSS, React Router, Three.js con React Three Fiber y Drei, Zod, Vitest.
El motor 3D se descarga solo al abrir un visor, para que la portada cargue rápido en el celular.

## Comandos

```bash
npm install
npm run dev      # web local en http://localhost:5173
npm test         # pruebas
npm run build    # versión para publicar, en dist/
```

## Publicación

`.github/workflows/publicar.yml` prueba cada cambio y publica la rama `main` en GitHub Pages.
También puede publicarse en Cloudflare Pages: comando `npm run build`, carpeta `dist`.

La construcción deja un archivo por cada ruta escrita como `path: '…'` en `src/router.tsx`, para que GitHub Pages
responda bien y no con «404». La imagen que sale al compartir el enlace es `public/vista-previa.jpg` (1200 × 630, menos
de 300 KB); los textos están en `index.html`. Al cambiar la imagen conviene darle otro nombre, porque WhatsApp y
Facebook guardan la anterior.

## Contenido clínico

Todo el contenido clínico se publica como `borrador` hasta que la revisora clínica del proyecto
lo revisa y lo firma con su nombre y la fecha. La web indica en cada pantalla que el contenido
es educativo y no reemplaza el criterio clínico.
