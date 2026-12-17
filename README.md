# SUTURAVIS

Web educativa en español para estudiantes de toda el área de salud: agujas, hilos,
instrumental, nudos y suturas en 3D, que se pueden girar y recorrer paso a paso.
Funciona en el navegador del celular o la laptop, sin instalar nada.

## Estado: fase 0 (base)

- Navegación por los 5 módulos: agujas y envases, hilos, evaluador, instrumental, nudos y suturas.
- Visor 3D genérico (`src/three/Viewer3D.tsx`): cámara orbital, luz de estudio, cuadrícula en milímetros
  y aviso si el dispositivo no soporta 3D. Lo reutilizarán las agujas, el instrumental y las animaciones.
- Generador de agujas (`src/three/needleGeometry.ts`): construye la aguja en 3D a partir de su curvatura
  (1/4, 3/8, 1/2, 5/8), cuerda, diámetro del alambre y tipo de punta (cónica, cortante reversa,
  cortante convencional, cónica-cortante, roma).
- Contenido en JSON validado con Zod (`src/content/`). Cada ficha tiene estado `borrador` o `revisado`;
  una ficha revisada exige nombre de quien revisa y fecha.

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

## Contenido clínico

Todo el contenido clínico se publica como `borrador` hasta que la revisora clínica del proyecto
lo revisa y lo firma con su nombre y la fecha. La web indica en cada pantalla que el contenido
es educativo y no reemplaza el criterio clínico.
