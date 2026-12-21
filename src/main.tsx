import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { UpdateBar } from './components/layout';
import { ToastProvider } from './components/ui';
import { AuthProvider } from './lib/auth';
import { installKeyNav } from './lib/keynav';
import { registerPwa } from './lib/pwa';
import { ThemeProvider } from './lib/theme';
import './styles.css';
// Standard colours (one brand colour, four status colours). Remove this line to go back to the old colours.
import './colors.css';

registerPwa();
installKeyNav();

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: (n, e) => n < 1 && !(e as { status?: number }).status, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <BrowserRouter>
          <ToastProvider>
            <AuthProvider>
              <App />
              <UpdateBar />
            </AuthProvider>
          </ToastProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
