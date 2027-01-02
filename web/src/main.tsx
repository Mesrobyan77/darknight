import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'

// Single entry: Tailwind plus the hand-written brand CSS, layered so utilities win.
import './styles/app.css'

import App from './App'
import { initTheme } from './store/theme'
import { useAuthStore } from './store/auth'
import { ApiError } from './lib/api'
import { speakForForms } from './lib/invalid'

initTheme()
speakForForms()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Only retry transient failures. A 404 or a 403 will not fix itself.
        if (error instanceof ApiError && !error.retryable) return false
        return failureCount < 2
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: { retry: false },
  },
})

// Restore the session before the first render settles, so protected routes do not flash.
void useAuthStore.getState().bootstrap()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </HelmetProvider>
  </React.StrictMode>,
)
