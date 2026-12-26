import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const role = user?.role || 'patient';
    if (!allowedRoles.includes(role)) {
      const fallback = role === 'doctor' ? '/doctor' : '/dashboard';
      return <Navigate to={fallback} replace />;
    }
  }

  return children;
}

export default ProtectedRoute;
