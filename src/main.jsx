import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initSentry } from './lib/sentry.js'

// Must be called before any rendering so errors during startup are captured.
initSentry()

const root = createRoot(document.getElementById('root'))
if (import.meta.env.DEV && location.pathname.startsWith('/design-preview')) {
  // Dev only: the raw design with its sample data, for side-by-side checks.
  import('./design/DesignApp.jsx').then(({ default: DesignApp }) => {
    const init = Object.fromEntries(new URLSearchParams(location.search))
    if (init.easy) init.easy = init.easy === '1'
    root.render(<DesignApp initialState={init} />)
  })
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
