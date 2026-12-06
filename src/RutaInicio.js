import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import ProtectedRoute from './ProtectedRoute';
import { esDispositivoConocidoUrtech } from './landingDispositivoHelpers';
import VistaLandingUrtech from './VistaLandingUrtech';

export default function RutaInicio({ children }) {
  const { session, cargando } = useAuth();

  if (cargando) {
    return (
      <div className="auth-cargando">
        <p>Cargando sesión...</p>
      </div>
    );
  }

  if (session) {
    return (
      <ProtectedRoute rolesPermitidos={['dueno', 'administrador', 'cajero', 'mesero']}>
        {children}
      </ProtectedRoute>
    );
  }

  if (esDispositivoConocidoUrtech()) {
    return <Navigate to="/login" replace />;
  }

  return <VistaLandingUrtech />;
}