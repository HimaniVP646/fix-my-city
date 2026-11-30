import WorkerDashboard from './pages/WorkerDashboard'
import AdminDashboard from './pages/AdminDashboard'
import EditComplaint from './pages/EditComplaint'
import MyComplaints from './pages/MyComplaints'
import Complaint from './pages/Complaint'
import Dashboard from './pages/Dashboard'
import ProtectedRoute from './ProtectedRoute';
import './App.css'
import { Routes, Route, Link, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'

function Home() {
  return (
    <div className="app">

      {/* NAVIGATION */}
      <nav className="navbar">
        <div className="logo">
          <span className="logo-icon">✦</span>
          FixMyCity<span className="logo-dot">.</span>
        </div>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#issues">Issues</a>
        </div>

        <div className="nav-buttons">
          <Link to="/login" className="login-btn">Login</Link>
          <Link to="/register" className="signup-btn">
            Get Started ↗
          </Link>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="hero" id="home">

        <div className="hero-content">

          <div className="hero-badge">
            <span className="live-dot"></span>
            SMART CITY • CIVIC ENGAGEMENT
          </div>

          <h1>
            A Better City.<br />
            <span>Starts With You.</span>
          </h1>

          <p>
            From potholes to broken streetlights, every problem deserves
            attention. Report issues in your neighbourhood, follow their
            progress, and help make your city a better place to live.
          </p>

          <p className="hero-extra-text">
            Together, we can make our streets cleaner, safer,
            and better for everyone.
          </p>

          <div className="hero-actions">

            <Link to="/login" className="primary-btn">
              Report an Issue ↗
            </Link>

            <a href="#about" className="secondary-btn">
              Discover How It Works ↓
            </a>

          </div>

          <div className="hero-note">
            <span>●</span> Your voice matters. Every report counts.
          </div>

        </div>

        {/* DIGITAL CITY VISUAL */}
        <div className="hero-visual">

          <div className="city-glow"></div>

          {/* FLOATING PARTICLES */}
          <div className="hero-particle particle-one"></div>
          <div className="hero-particle particle-two"></div>
          <div className="hero-particle particle-three"></div>
          <div className="hero-particle particle-four"></div>
          <div className="hero-particle particle-five"></div>

          {/* CITY BUILDINGS */}
          <div className="city-art">

            <div className="building building-one">
              <span></span><span></span><span></span>
              <span></span><span></span><span></span>
            </div>

            <div className="building building-two">
              <span></span><span></span><span></span>
              <span></span><span></span><span></span>
              <span></span><span></span><span></span>
            </div>

            <div className="building building-three">
              <span></span><span></span><span></span>
              <span></span><span></span><span></span>
            </div>

            <div className="building building-four">
              <span></span><span></span><span></span>
              <span></span><span></span><span></span>
            </div>

          </div>

        </div>

      </section>

      {/* STATISTICS */}
      <section className="stats">

        <div className="stat-card">
          <h2>500<span>+</span></h2>
          <p>Complaints Received</p>
        </div>

        <div className="stat-card">
          <h2>320<span>+</span></h2>
          <p>Issues Resolved</p>
        </div>

        <div className="stat-card">
          <h2>150<span>+</span></h2>
          <p>Active Citizens</p>
        </div>

        <div className="stat-card">
          <h2>85<span>%</span></h2>
          <p>Resolution Rate</p>
        </div>

      </section>

      {/* CIVIC ISSUES */}
      <section className="issues-section" id="issues">

        <div className="section-heading">
          <span>WHAT NEEDS ATTENTION?</span>

          <h2>One Platform. Every Civic Issue.</h2>

          <p>
            From damaged roads to water leakage,
            report problems affecting your neighbourhood.
          </p>
        </div>

        <div className="issues-grid">

          <div className="issue-card">
            <div className="issue-icon">🚧</div>
            <h3>Road Damage</h3>
            <p>
              Report potholes, damaged roads and unsafe streets.
            </p>
            <span className="issue-number">
              01 / INFRASTRUCTURE
            </span>
          </div>

          <div className="issue-card">
            <div className="issue-icon">♻️</div>
            <h3>Garbage</h3>
            <p>
              Report waste accumulation and sanitation problems.
            </p>
            <span className="issue-number">
              02 / SANITATION
            </span>
          </div>

          <div className="issue-card">
            <div className="issue-icon">💧</div>
            <h3>Water Leakage</h3>
            <p>
              Report leaking pipelines and water supply issues.
            </p>
            <span className="issue-number">
              03 / WATER SUPPLY
            </span>
          </div>

          <div className="issue-card">
            <div className="issue-icon">💡</div>
            <h3>Street Lights</h3>
            <p>
              Report damaged lights and poorly lit public areas.
            </p>
            <span className="issue-number">
              04 / PUBLIC SAFETY
            </span>
          </div>

        </div>

      </section>

      {/* HOW IT WORKS */}
      <section className="about-section" id="about">

        <div className="section-heading">
          <span>SIMPLE. TRANSPARENT. EFFECTIVE.</span>

          <h2>How FixMyCity Works</h2>

          <p>
            Three simple steps to make a difference in your city.
          </p>
        </div>

        <div className="about-grid">

          <div>
            <span className="step-number">01</span>
            <h3>Report an Issue</h3>
            <p>
              Submit complaints with descriptions,
              categories, locations and photographs.
            </p>
          </div>

          <div>
            <span className="step-number">02</span>
            <h3>Track Progress</h3>
            <p>
              Follow complaint status and monitor
              progress from submission to resolution.
            </p>
          </div>

          <div>
            <span className="step-number">03</span>
            <h3>Get It Resolved</h3>
            <p>
              Municipal authorities coordinate with
              field workers to resolve reported issues.
            </p>
          </div>

        </div>

      </section>

      <section className="final-cta">
        <span>BUILD A BETTER COMMUNITY</span>

        <h2>A Better City Starts With One Report.</h2>

        <p>
          Every civic issue reported is a step towards meaningful change.
          Join your community in creating cleaner, safer, and better
          neighbourhoods through collective action.
        </p>

        <Link to="/register" className="primary-btn">
          Get Started with FixMyCity ↗
        </Link>
      </section>

      {/* FOOTER */}
      <footer className="footer">

        <div className="logo">
          <span className="logo-icon">✦</span>
          FixMyCity<span className="logo-dot">.</span>
        </div>

        <p>
          Building Better Cities Together. © 2026 FixMyCity.
        </p>

      </footer>

    </div>
  )
}


function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* Citizen-only pages */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['citizen']}>
            <Dashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/complaint"
        element={
          <ProtectedRoute allowedRoles={['citizen']}>
            <Complaint />
          </ProtectedRoute>
        }
      />

      <Route
        path="/my-complaints"
        element={
          <ProtectedRoute allowedRoles={['citizen']}>
            <MyComplaints />
          </ProtectedRoute>
        }
      />

      <Route
        path="/edit-complaint/:id"
        element={
          <ProtectedRoute allowedRoles={['citizen']}>
            <EditComplaint />
          </ProtectedRoute>
        }
      />

      {/* Admin-only page */}
      <Route
        path="/admin-dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      {/* Worker-only page */}
      <Route
        path="/worker-dashboard"
        element={
          <ProtectedRoute allowedRoles={['worker']}>
            <WorkerDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
