import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts'
import './index.css'
import App from './App.tsx'
import {LiveProofreading} from './components/ui/LiveProofreading'
import {NativeUpdates} from './components/ui/NativeUpdates'
import {PwaProvider} from './contexts/PwaProvider'
import { ThemeProvider } from './contexts/ThemeProvider'
import { AuthProvider } from './contexts/AuthProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PwaProvider><ThemeProvider>
      <AuthProvider>
        <App /><NativeUpdates /><LiveProofreading />
      </AuthProvider>
    </ThemeProvider></PwaProvider>
  </StrictMode>,
)

