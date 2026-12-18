import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are bundled (the venue network may have no internet). Unicode-range chunks load on demand.
import '@fontsource/noto-sans-tc/700.css';
import '@fontsource/noto-sans-tc/900.css';
import '@fontsource/noto-serif-tc/900.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/jetbrains-mono/700.css';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
