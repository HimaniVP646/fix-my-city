
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('citizen');

  const googleButtonRef = useRef(null);
  const navigate = useNavigate();

  const roles = [
    {
      value: 'citizen',
      title: 'Citizen',
      description: 'Report and track civic issues',
      icon: '👤',
    },
    {
      value: 'worker',
      title: 'Field Worker',
      description: 'Manage assigned tasks',
      icon: '🦺',
    },
    {
      value: 'admin',
      title: 'Admin',
      description: 'Manage complaints and workers',
      icon: '🛡️',
    },
  ];

  function redirectUser(role) {
    if (role === 'admin') {
      navigate('/admin-dashboard');
    } else if (role === 'worker') {
      navigate('/worker-dashboard');
    } else {
      navigate('/dashboard');
    }
  }

  async function handleLogin(e) {
    e.preventDefault();

    try {
      const response = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const { token, user } = response.data;

      // Check whether the selected role matches
      // the actual role stored in the database.
      if (user.role !== selectedRole) {
        alert(
          `This account belongs to the ${
            user.role === 'admin'
              ? 'Admin'
              : user.role === 'worker'
              ? 'Field Worker'
              : 'Citizen'
          } role. Please select the correct role.`
        );
        return;
      }

      localStorage.setItem('accessToken', token);
      localStorage.setItem('loggedInUser', JSON.stringify(user));

      alert(`Welcome ${user.name}!`);

      redirectUser(user.role);
    } catch (error) {
      alert(error.message);
    }
  }

  async function handleGoogleLogin(googleResponse) {
    if (selectedRole !== 'citizen') {
      alert('Google login is available for citizens only.');
      return;
    }

    try {
      const response = await apiRequest('/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          credential: googleResponse.credential,
        }),
      });

      const { token, user } = response.data;

      if (user.role !== 'citizen') {
        alert('Google login is available for citizens only.');
        return;
      }

      localStorage.setItem('accessToken', token);
      localStorage.setItem('loggedInUser', JSON.stringify(user));

      alert(`Welcome ${user.name}!`);
      navigate('/dashboard');
    } catch (error) {
      alert(error.message);
    }
  }

  useEffect(() => {
    if (selectedRole !== 'citizen') {
      return;
    }

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    if (!clientId || !googleButtonRef.current) {
      console.error('Google Client ID is missing.');
      return;
    }

    const renderGoogleButton = () => {
      if (!window.google?.accounts?.id || !googleButtonRef.current) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleLogin,
      });

      googleButtonRef.current.innerHTML = '';

      window.google.accounts.id.renderButton(
        googleButtonRef.current,
        {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width: 300,
        }
      );
    };

    const script = document.getElementById(
      'google-identity-services'
    );

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      script?.addEventListener('load', renderGoogleButton);
    }

    return () => {
      script?.removeEventListener('load', renderGoogleButton);
    };
  }, [selectedRole]);

  return (
    <div className="auth-container">
      <form className="auth-card" onSubmit={handleLogin}>
        <h1>Welcome Back!</h1>
        <p>Login to your FixMyCity account</p>

        <label>Select Your Role</label>

        <div
          className="role-selection"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '10px',
            marginBottom: '20px',
          }}
        >
          {roles.map((role) => {
            const isSelected = selectedRole === role.value;

            return (
              <button
                key={role.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedRole(role.value)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  minWidth: 0,
                  padding: '14px 6px',
                  borderRadius: '12px',
                  border: isSelected
                    ? '2px solid #16a34a'
                    : '1px solid #d1d5db',
                  background: isSelected ? '#f0fdf4' : '#ffffff',
                  color: '#1f2937',
                  cursor: 'pointer',
                  boxShadow: isSelected
                    ? '0 0 0 2px rgba(22,163,74,0.08)'
                    : 'none',
                }}
              >
                <span style={{ fontSize: '25px' }}>
                  {role.icon}
                </span>

                <strong
                  style={{
                    fontSize: '13px',
                    textAlign: 'center',
                  }}
                >
                  {role.title}
                </strong>

                <span
                  style={{
                    fontSize: '10px',
                    textAlign: 'center',
                    lineHeight: '1.4',
                    color: '#64748b',
                  }}
                >
                  {role.description}
                </span>

                {isSelected && (
                  <span
                    style={{
                      fontSize: '10px',
                      color: '#15803d',
                      fontWeight: '600',
                    }}
                  >
                    ✓ Selected
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <label>Email Address</label>
        <input
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label>Password</label>
        <input
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button type="submit">Login</button>

        {selectedRole === 'citizen' && (
          <>
            <div className="auth-divider">
              <span>OR</span>
            </div>

            <div
              className="google-signin-button"
              ref={googleButtonRef}
            />
          </>
        )}

        <p className="auth-link">
          Don't have an account? <Link to="/register">Register</Link>
        </p>

        <Link to="/" className="back-link">
          ← Back to Home
        </Link>
      </form>
    </div>
  );
}

export default Login;
