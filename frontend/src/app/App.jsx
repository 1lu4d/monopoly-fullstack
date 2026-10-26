import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from '../features/auth/RequireAuth.jsx';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { LobbyPage } from '../features/lobby/LobbyPage.jsx';
import { GamePage } from '../features/game/GamePage.jsx';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<LobbyPage />} />
          <Route path="/room/:roomId" element={<GamePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}
