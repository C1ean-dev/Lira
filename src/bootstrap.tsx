import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { markStartup } from './utils/startupTrace'
import './index.css'
import { initializeCustomAssets } from './store/useCustomAssetsStore'
import { initializeSavedSpaces } from './store/useSavedSpacesStore'

markStartup('graph')

async function start() {
  await initializeCustomAssets()
  markStartup('assets')
  await initializeSavedSpaces()
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  )
  if (!/^(off|disabled|false)$/i.test(import.meta.env.VITE_ACCOUNT_SYNC_URL?.trim() || '')) {
    void import('./services/accountSync').then(({ startAccountSync }) => startAccountSync()).catch(error => {
      console.warn('[Account] Failed to initialize account sync:', error)
    })
  }
}
void start().catch(error => {
  console.error('[Assets] Startup failed:', error)
  const status = document.getElementById('boot-splash-status')
  if (status) status.textContent = 'Não foi possível carregar os assets. Seus dados foram preservados. Feche e abra novamente.'
})
