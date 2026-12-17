import { createBrowserRouter } from 'react-router'
import Layout from './components/Layout'
import { MODULOS } from './data/modulos'
import Home from './pages/Home'
import ModulePlaceholder from './pages/ModulePlaceholder'
import NeedlesPage from './pages/NeedlesPage'
import NotFound from './pages/NotFound'

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Home /> },
        { path: 'agujas', element: <NeedlesPage /> },
        ...MODULOS.filter((m) => m.ruta !== 'agujas').map((m) => ({
          path: m.ruta,
          element: <ModulePlaceholder modulo={m} />,
        })),
        { path: '*', element: <NotFound /> },
      ],
    },
  ],
  // En GitHub Pages la web vive en /<repositorio>/; en local, en la raíz.
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
)
