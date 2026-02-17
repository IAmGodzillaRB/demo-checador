import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import 'antd/dist/reset.css'
import { ConfigProvider } from 'antd'
import esES from 'antd/locale/es_ES'
import dayjs from 'dayjs'
import 'dayjs/locale/es'
import weekday from 'dayjs/plugin/weekday'
import localeData from 'dayjs/plugin/localeData'
import isoWeek from 'dayjs/plugin/isoWeek'

// Importar scripts de corrección para desarrollo
if (import.meta.env.DEV) {
  import('./scripts/corregirVacacionesAprobadas');
}

// Configurar plugins de dayjs
dayjs.extend(weekday)
dayjs.extend(localeData)
dayjs.extend(isoWeek)

// Configurar dayjs en español
dayjs.locale('es')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={esES}
      theme={{
        token: {
          fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          colorPrimary: '#3B82F6',
          colorText: '#111827',
          colorTextSecondary: '#6B7280',
          colorBgBase: '#FFFFFF',
          colorBgContainer: '#FFFFFF',
          colorBorder: '#E5E7EB',
          borderRadius: 8,
          wireframe: true,
        },
      }}
    >
      <App />
    </ConfigProvider>
  </StrictMode>,
)
