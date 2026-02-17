import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/dashboard/MainLayout';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './services/ProtectedRoute';
import SetPasswordPage from './pages/dashboard/SetPasswordPage';
import PWAAutoUpdate from './components/PWAAutoUpdate';

const App = () => {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Navigate to="/usuarios/login" replace />} />
          <Route path="/usuarios/login" element={<Login />} />
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route
            path="/dashboard/*"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
        {/* Componente para manejar actualizaciones PWA */}
        <PWAAutoUpdate />
      </Router>
    </AuthProvider>
  );
};

export default App;