import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { GameProvider } from './hooks/useGame';

const HostPage = lazy(() => import('./pages/host/HostPage'));
const PlayPage = lazy(() => import('./pages/play/PlayPage'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));
const DevSvg = lazy(() => import('./pages/DevSvg'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/host" element={<GameProvider role="host"><HostPage /></GameProvider>} />
          <Route path="/play" element={<GameProvider role="player"><PlayPage /></GameProvider>} />
          <Route path="/admin" element={<GameProvider role="admin"><AdminPage /></GameProvider>} />
          <Route path="/dev/svg" element={<DevSvg />} />
          <Route path="*" element={<Navigate to="/play" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
