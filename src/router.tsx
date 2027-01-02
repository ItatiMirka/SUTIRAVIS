import { lazy, Suspense } from 'react'
import { createBrowserRouter, createMemoryRouter } from 'react-router'
import Layout from './components/Layout'
import { MODULOS } from './data/modulos'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import EnvasesPage from './pages/EnvasesPage'
import NeedlesPage from './pages/NeedlesPage'
import NotFound from './pages/NotFound'
import HilosPage from './pages/HilosPage'
import ComparadorHilosPage from './pages/ComparadorHilosPage'
import EvaluadorPage from './pages/EvaluadorPage'
import ReglasEvaluadorPage from './pages/ReglasEvaluadorPage'
import InstrumentalPage from './pages/InstrumentalPage'
import ReconocerInstrumentoPage from './pages/ReconocerInstrumentoPage'
import NudosPage from './pages/NudosPage'
import ProgresoPage from './pages/ProgresoPage'
import ComentariosPage from './pages/ComentariosPage'
import PrivacidadPage from './pages/PrivacidadPage'
import TerminosPage from './pages/TerminosPage'

// Estas dos páginas calculan las animaciones (y la de grabación dibuja 3D): se descargan aparte.
const RevisionNudosPage = lazy(() => import('./pages/RevisionNudosPage'))
const GrabarNudoPage = lazy(() => import('./pages/GrabarNudoPage'))
// La práctica con cámara y la medición por foto también se descargan aparte.
const PracticarPage = lazy(() => import('./pages/PracticarPage'))
const MedirPage = lazy(() => import('./pages/MedirPage'))
const ValidacionPage = lazy(() => import('./pages/ValidacionPage'))
const MarcadorPage = lazy(() => import('./pages/MarcadorPage'))
// El lector de fotos de envases también se descarga aparte.
const LeerFotoPage = lazy(() => import('./pages/LeerFotoPage'))
const cargando = <p className="p-6 text-sm text-acero">Cargando…</p>

const rutas = [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Home /> },
        { path: 'agujas', element: <NeedlesPage /> },
        { path: 'agujas/envases', element: <EnvasesPage /> },
        { path: 'agujas/envases/foto', element: <Suspense fallback={cargando}><LeerFotoPage /></Suspense> },
        { path: 'hilos', element: <HilosPage /> },
        { path: 'hilos/comparar', element: <ComparadorHilosPage /> },
        { path: 'evaluador', element: <EvaluadorPage /> },
        { path: 'evaluador/reglas', element: <ReglasEvaluadorPage /> },
        { path: 'instrumental', element: <InstrumentalPage /> },
        { path: 'instrumental/reconocer', element: <ReconocerInstrumentoPage /> },
        { path: 'nudos-y-suturas', element: <NudosPage /> },
        {
          path: 'nudos-y-suturas/revision',
          element: (
            <Suspense fallback={cargando}>
              <RevisionNudosPage />
            </Suspense>
          ),
        },
        { path: 'progreso', element: <ProgresoPage /> },
        { path: 'comentarios', element: <ComentariosPage /> },
        { path: 'privacidad', element: <PrivacidadPage /> },
        { path: 'terminos', element: <TerminosPage /> },
        { path: 'nudos-y-suturas/practicar', element: <Suspense fallback={cargando}><PracticarPage /></Suspense> },
        { path: 'nudos-y-suturas/medir', element: <Suspense fallback={cargando}><MedirPage /></Suspense> },
        { path: 'nudos-y-suturas/validacion', element: <Suspense fallback={cargando}><ValidacionPage /></Suspense> },
        { path: 'nudos-y-suturas/marcador', element: <Suspense fallback={cargando}><MarcadorPage /></Suspense> },
        ...MODULOS.filter((m) => !m.disponible).map((m) => ({
          path: m.ruta,
          element: <ModulePlaceholder modulo={m} />,
        })),
        { path: '*', element: <NotFound /> },
      ],
    },
    // Sin menú ni pie: la usa el script que graba los videos MP4.
    {
      path: '/nudos-y-suturas/grabar',
      element: (
        <Suspense fallback={cargando}>
          <GrabarNudoPage />
        </Suspense>
      ),
    },
]

// En una vista previa incrustada (por ejemplo dentro de Claude) la dirección
// de la página no se puede cambiar: la navegación vive en memoria.
export const router =
  import.meta.env.VITE_ROUTER === 'memoria'
    ? createMemoryRouter(rutas)
    : createBrowserRouter(
        rutas,
        // En GitHub Pages la web vive en /<repositorio>/; en local, en la raíz.
        { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
      )
