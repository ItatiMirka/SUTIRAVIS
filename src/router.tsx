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

const rutas = [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Home /> },
        { path: 'agujas', element: <NeedlesPage /> },
        { path: 'agujas/envases', element: <EnvasesPage /> },
        { path: 'hilos', element: <HilosPage /> },
        { path: 'hilos/comparar', element: <ComparadorHilosPage /> },
        { path: 'evaluador', element: <EvaluadorPage /> },
        { path: 'evaluador/reglas', element: <ReglasEvaluadorPage /> },
        { path: 'instrumental', element: <InstrumentalPage /> },
        { path: 'instrumental/reconocer', element: <ReconocerInstrumentoPage /> },
        ...MODULOS.filter((m) => !m.disponible).map((m) => ({
          path: m.ruta,
          element: <ModulePlaceholder modulo={m} />,
        })),
        { path: '*', element: <NotFound /> },
      ],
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
