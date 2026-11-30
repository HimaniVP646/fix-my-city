import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiRequest } from '../api'

function Dashboard() {
  const navigate = useNavigate()

  const user = JSON.parse(localStorage.getItem('loggedInUser') || 'null')

  const [complaints, setComplaints] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function fetchComplaints() {
      try {
        setLoading(true)
        setError('')

        const response = await apiRequest('/complaints/my')

        setComplaints(response.data.items || [])
      } catch (err) {
        setError(err.message || 'Unable to load your complaints.')
      } finally {
        setLoading(false)
      }
    }

    fetchComplaints()
  }, [])

  const totalComplaints = complaints.length

  const pendingComplaints = complaints.filter(
    c => c.status === 'Pending'
  ).length

  const inProgressComplaints = complaints.filter(
    c => c.status === 'In Progress'
  ).length

  const resolvedComplaints = complaints.filter(
    c => c.status === 'Resolved'
  ).length

  const recentComplaints = [...complaints]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 4)

  function formatDate(date) {
    if (!date) return 'N/A'

    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  function handleLogout() {
    localStorage.removeItem('loggedInUser')
    localStorage.removeItem('accessToken')
    navigate('/login')
  }

  return (
    <div className="urban-dashboard">

      {/* SIDEBAR */}
      <aside className="urban-sidebar">

        <div className="urban-brand">
          <span className="brand-symbol">✦</span>
          <span>FixMyCity<span className="brand-highlight">.</span></span>
        </div>

        <div className="sidebar-caption">WORKSPACE</div>

        <Link to="/dashboard" className="urban-nav active">
          <span>▦</span> Dashboard
        </Link>

        <Link to="/complaint" className="urban-nav">
          <span>＋</span> Report an Issue
        </Link>

        <Link to="/my-complaints" className="urban-nav">
          <span>▤</span> My Complaints
        </Link>

        <div className="urban-sidebar-bottom">

          <div className="sidebar-user">
            <div className="urban-avatar">
              {user?.name?.charAt(0).toUpperCase() || 'C'}
            </div>

            <div>
              <strong>{user?.name || 'Citizen'}</strong>
              <small>Citizen Account</small>
            </div>
          </div>

          <button className="urban-logout" onClick={handleLogout}>
            ↪ Logout
          </button>

        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="urban-main">

        {/* HEADER */}
        <header className="urban-header">
          <div>
            <span className="urban-eyebrow">CITIZEN PORTAL / OVERVIEW</span>
            <h2>Dashboard</h2>
            <p>Monitor your reports and make your city better.</p>
          </div>

          <Link to="/complaint" className="urban-header-button">
            + Report an Issue
          </Link>
        </header>

        {/* WELCOME BANNER */}
        <section className="urban-welcome">

          <div className="welcome-content">
            <span className="welcome-label">
              ✦ YOUR CITY NEEDS YOUR VOICE
            </span>

            <h1>
  ನಮಸ್ಕಾರ,<br />
  <span>{user?.name || 'Citizen'}!</span>
</h1>

            <p>
              Every reported issue brings us one step closer
              to a cleaner, safer and smarter city.
            </p>

            <Link to="/complaint" className="urban-primary-button">
              Report a Problem ↗
            </Link>
          </div>

          <div className="welcome-decoration">
            <div className="decoration-circle">✦</div>
            <div className="decoration-text">
              <span>YOUR ACTION</span>
              <strong>MATTERS.</strong>
            </div>
          </div>

        </section>

        {/* STATISTICS */}
        <section className="urban-stats">

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Total Reports</span>
              <span className="urban-stat-icon cyan">▤</span>
            </div>
            <h2>{loading ? '—' : totalComplaints}</h2>
            <p>All submitted complaints</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Pending</span>
              <span className="urban-stat-icon yellow">◷</span>
            </div>
            <h2>{loading ? '—' : pendingComplaints}</h2>
            <p>Awaiting attention</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>In Progress</span>
              <span className="urban-stat-icon purple">⚙</span>
            </div>
            <h2>{loading ? '—' : inProgressComplaints}</h2>
            <p>Currently being handled</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Resolved</span>
              <span className="urban-stat-icon green">✓</span>
            </div>
            <h2>{loading ? '—' : resolvedComplaints}</h2>
            <p>Successfully completed</p>
          </div>

        </section>

        {/* RECENT COMPLAINTS */}
        <section className="urban-recent">

          <div className="urban-section-header">
            <div>
              <span className="urban-eyebrow">ACTIVITY</span>
              <h2>Recent Complaints</h2>
              <p>Keep track of your recently submitted reports.</p>
            </div>

            <Link to="/my-complaints" className="urban-view-all">
              View All Reports →
            </Link>
          </div>

          {loading ? (

            <div className="urban-empty">
              <h3>Loading your complaints...</h3>
            </div>

          ) : error ? (

            <div className="urban-empty">
              <h3>Unable to load complaints</h3>
              <p>{error}</p>
            </div>

          ) : recentComplaints.length === 0 ? (

            <div className="urban-empty">

              <div className="empty-icon">▤</div>

              <h3>No complaints submitted yet</h3>

              <p>
                Your reported civic issues will appear here.
                Start by reporting your first issue.
              </p>

              <Link to="/complaint" className="urban-primary-button">
                + Create Your First Report
              </Link>

            </div>

          ) : (

            <div className="urban-table-wrapper">

              <table className="urban-table">

                <thead>
                  <tr>
                    <th>COMPLAINT</th>
                    <th>CATEGORY</th>
                    <th>LOCATION</th>
                    <th>DATE</th>
                    <th>STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {recentComplaints.map(complaint => (

                    <tr key={complaint.complaint_id || complaint._id}>

                      <td>
                        <strong>{complaint.title}</strong>
                        <small>
                          ID: {complaint.complaint_id || complaint._id}
                        </small>
                      </td>

                      <td>{complaint.category}</td>

                      <td>
                        {complaint.location?.address || 'N/A'}
                      </td>

                      <td>{formatDate(complaint.created_at)}</td>

                      <td>
                        <span
                          className={`urban-status ${complaint.status?.toLowerCase().replace(/\s+/g, '-')}`}
                        >
                          {complaint.status}
                        </span>
                      </td>

                    </tr>

                  ))}
                </tbody>

              </table>

            </div>

          )}

        </section>

        {/* FOOTER */}
        <footer className="urban-footer">
          <span>© 2026 FixMyCity – UrbanPulse</span>
          <span>Building Better Cities Together ✦</span>
        </footer>

      </main>
    </div>
  )
}

export default Dashboard
