
import { Navigate } from 'react-router-dom';

function getValidSession() {
  const token = localStorage.getItem('accessToken');
  const storedUser = localStorage.getItem('loggedInUser');

  if (!token || !storedUser) {
    return null;
  }

  try {
    const user = JSON.parse(storedUser);
    const payload = JSON.parse(
      atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );

    if (!user?.role || !payload.exp || payload.exp * 1000 <= Date.now()) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

function getDashboardPath(role) {
  if (role === 'admin') return '/admin-dashboard';
  if (role === 'worker') return '/worker-dashboard';
  if (role === 'citizen') return '/dashboard';

  return '/login';
}

function ProtectedRoute({ allowedRoles, children }) {
  const user = getValidSession();

  if (!user) {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('loggedInUser');

    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  return children;
}

export default ProtectedRoute;
