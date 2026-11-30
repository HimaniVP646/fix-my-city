
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from '../api'

const API_SERVER = 'http://127.0.0.1:5000'

function getId(item) {
  return item?.id || item?._id || ''
}

function getImageUrl(url) {
  if (!url) return ''
  return url.startsWith('http') ? url : `${API_SERVER}${url}`
}

function AdminDashboard() {
  const navigate = useNavigate()

  const [activeSection, setActiveSection] = useState('dashboard')

  const [complaints, setComplaints] = useState([])
  const [workers, setWorkers] = useState([])
  const [departments, setDepartments] = useState([])
  const [statistics, setStatistics] = useState({})
  const [assignments, setAssignments] = useState({})

  const [showWorkerForm, setShowWorkerForm] = useState(false)

  const [newWorker, setNewWorker] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    department_id: ''
  })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState('')
  const [creatingWorker, setCreatingWorker] = useState(false)
  const [workerMessage, setWorkerMessage] = useState('')

  // Fetch dashboard data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const [
        complaintResponse,
        workerResponse,
        departmentResponse,
        dashboardResponse
      ] = await Promise.all([
        apiRequest('/admin/complaints?limit=100'),
        apiRequest('/admin/workers'),
        apiRequest('/admin/departments'),
        apiRequest('/admin/dashboard')
      ])

      const complaintItems = complaintResponse.data.items || []
      const workerItems = workerResponse.data || []
      const departmentItems = departmentResponse.data || []

      setComplaints(complaintItems)
      setWorkers(workerItems.filter(worker => worker.is_active !== false))
      setDepartments(departmentItems)
      setStatistics(dashboardResponse.data || {})

      const initialAssignments = {}

      complaintItems.forEach(complaint => {
        const id = complaint.complaint_id || getId(complaint)

        initialAssignments[id] = {
          department: complaint.department_id || '',
          worker:
            complaint.assigned_worker?.id ||
            complaint.assigned_worker_id ||
            ''
        }
      })

      setAssignments(initialAssignments)

    } catch (err) {
      setError(err.message || 'Unable to load admin dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const total = statistics.total_complaints ?? complaints.length
  const pending = statistics.pending_complaints ?? 0
  const inProgress = statistics.in_progress_complaints ?? 0
  const resolved = statistics.resolved_complaints ?? 0

  function handleLogout() {
    localStorage.removeItem('loggedInUser')
    localStorage.removeItem('accessToken')
    navigate('/login')
  }

  function handleWorkerInput(event) {
    const { name, value } = event.target

    setNewWorker(previous => ({
      ...previous,
      [name]: value
    }))
  }

  // Create worker account
  async function handleCreateWorker(event) {
    event.preventDefault()
    setWorkerMessage('')

    if (
      !newWorker.name.trim() ||
      !newWorker.email.trim() ||
      !newWorker.password ||
      !newWorker.department_id
    ) {
      setWorkerMessage('Please fill in all required fields.')
      return
    }

    try {
      setCreatingWorker(true)

      await apiRequest('/admin/workers', {
        method: 'POST',
        body: JSON.stringify({
          name: newWorker.name.trim(),
          email: newWorker.email.trim(),
          password: newWorker.password,
          phone: newWorker.phone.trim(),
          department_id: newWorker.department_id
        })
      })

      setWorkerMessage('Worker account created successfully!')

      setNewWorker({
        name: '',
        email: '',
        password: '',
        phone: '',
        department_id: ''
      })

      await fetchData()
      setShowWorkerForm(false)

    } catch (err) {
      setWorkerMessage(err.message || 'Unable to create worker account.')
    } finally {
      setCreatingWorker(false)
    }
  }

  // Verify or reject complaint
  async function handleVerification(complaint, action) {
    const ref = complaint.complaint_id || getId(complaint)

    let remarks = ''

    if (action === 'reject') {
      remarks = window.prompt('Enter the reason for rejecting this complaint:')

      if (!remarks || remarks.trim().length < 3) {
        alert('Please provide a rejection reason of at least 3 characters.')
        return
      }
    }

    try {
      setActionLoading(ref)

      await apiRequest(
        `/admin/complaints/${encodeURIComponent(ref)}/verify`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action, remarks })
        }
      )

      alert(
        action === 'verify'
          ? 'Complaint verified successfully!'
          : 'Complaint rejected.'
      )

      await fetchData()

    } catch (err) {
      alert(err.message || 'Unable to update complaint.')
    } finally {
      setActionLoading('')
    }
  }

  // Assign or reassign complaint
  async function handleAssignment(complaint) {
    const ref = complaint.complaint_id || getId(complaint)
    const selected = assignments[ref]

    if (!selected?.department || !selected?.worker) {
      alert('Please select a department and field worker.')
      return
    }

    try {
      setActionLoading(ref)

      await apiRequest(
        `/admin/complaints/${encodeURIComponent(ref)}/assign`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            department_id: selected.department,
            worker_id: selected.worker
          })
        }
      )

      alert('Complaint assigned successfully!')
      await fetchData()

    } catch (err) {
      alert(err.message || 'Unable to assign complaint.')
    } finally {
      setActionLoading('')
    }
  }

  // Approve completed work or request rework
  async function handleResolution(complaint, action) {
    const ref = complaint.complaint_id || getId(complaint)

    let remarks = ''

    if (action === 'rework') {
      remarks = window.prompt('Enter the reason for requesting rework:')

      if (!remarks || remarks.trim().length < 3) {
        alert('Please provide rework remarks of at least 3 characters.')
        return
      }
    }

    try {
      setActionLoading(ref)

      await apiRequest(
        `/admin/complaints/${encodeURIComponent(ref)}/resolve`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action, remarks })
        }
      )

      alert(
        action === 'approve'
          ? 'Work verified. Complaint resolved!'
          : 'Complaint sent back for rework.'
      )

      await fetchData()

    } catch (err) {
      alert(err.message || 'Unable to update resolution.')
    } finally {
      setActionLoading('')
    }
  }

  function updateAssignment(ref, field, value) {
    setAssignments(previous => ({
      ...previous,
      [ref]: {
        ...previous[ref],
        [field]: value,
        ...(field === 'department' ? { worker: '' } : {})
      }
    }))
  }

  function changeSection(section) {
    setActiveSection(section)
    setShowWorkerForm(false)
    setWorkerMessage('')
  }

  return (
    <div className="admin-page">

      {/* SIDEBAR */}
      <aside className="admin-sidebar">

        <h2>✦ FixMyCity</h2>

        <p className="admin-label">ADMIN PANEL</p>

        <button
          type="button"
          className={`admin-menu ${activeSection === 'dashboard' ? 'active' : ''}`}
          onClick={() => changeSection('dashboard')}
        >
          📊 Dashboard
        </button>

        <button
          type="button"
          className={`admin-menu ${activeSection === 'complaints' ? 'active' : ''}`}
          onClick={() => changeSection('complaints')}
        >
          📋 Civic Issue Management
        </button>

        <button
          type="button"
          className={`admin-menu ${activeSection === 'workers' ? 'active' : ''}`}
          onClick={() => changeSection('workers')}
        >
          👷 Operations Personnel
        </button>

        <button
          type="button"
          className="admin-logout"
          onClick={handleLogout}
        >
          Logout
        </button>

      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">

        <header className="admin-header">

          <div>
            <h1>City Operations Center</h1>
            <p>
              Monitor civic issues, coordinate response teams,
              and oversee city services.
            </p>
          </div>

          <div className="admin-profile">
            🛡️ City Operations Authority
          </div>

        </header>

        {error && (
          <div className="admin-empty">
            <p>{error}</p>
            <button type="button" onClick={fetchData}>
              Retry
            </button>
          </div>
        )}

        {loading && !error && (
          <p className="admin-empty">Loading dashboard data...</p>
        )}

        {/* DASHBOARD SECTION */}
        {activeSection === 'dashboard' && (

          <>
            <section className="admin-welcome">
              <h2>Welcome, City Operations Authority! 👋</h2>
              <p>
                Monitor public issues, assign departments,
                and ensure every civic complaint receives attention.
              </p>
            </section>

            <section className="admin-stats">

              <div className="admin-stat-card">
                <h3>Total Complaints</h3>
                <h1>{loading ? '—' : total}</h1>
              </div>

              <div className="admin-stat-card">
                <h3>Pending</h3>
                <h1>{loading ? '—' : pending}</h1>
              </div>

              <div className="admin-stat-card">
                <h3>In Progress</h3>
                <h1>{loading ? '—' : inProgress}</h1>
              </div>

              <div className="admin-stat-card">
                <h3>Resolved</h3>
                <h1>{loading ? '—' : resolved}</h1>
              </div>

            </section>
          </>
        )}

        {/* CIVIC ISSUE MANAGEMENT */}
        {activeSection === 'complaints' && (

          <section className="admin-complaints">

            <h2>Reported Civic Issues</h2>

            {!loading && complaints.length === 0 && (
              <p className="admin-empty">
                No complaints have been submitted yet.
              </p>
            )}

            {complaints.map(complaint => {
              const ref = complaint.complaint_id || getId(complaint)
              const selected = assignments[ref] || {}

              const availableWorkers = workers.filter(
                worker => worker.department_id === selected.department
              )

              const isBusy = actionLoading === ref

              return (
                <div className="admin-complaint-card" key={ref}>

                  <div className="admin-complaint-top">
                    <div>
                      <h3>{complaint.title}</h3>
                      <p>Complaint ID: {ref}</p>
                    </div>

                    <span className="admin-status">
                      {complaint.status}
                    </span>
                  </div>

                  <div className="admin-complaint-details">

                    <p>
                      <strong>Category:</strong> {complaint.category}
                    </p>

                    {complaint.subcategory && (
                      <p>
                        <strong>Subcategory:</strong> {complaint.subcategory}
                      </p>
                    )}

                    <p>
                      <strong>Location:</strong>{' '}
                      {complaint.location?.address || 'Not provided'}
                    </p>

                    <p>
                      <strong>Description:</strong> {complaint.description}
                    </p>

                    <p>
                      <strong>Citizen:</strong>{' '}
                      {complaint.citizen?.name || 'N/A'}
                    </p>

                    <p>
                      <strong>Citizen Email:</strong>{' '}
                      {complaint.citizen?.email || 'N/A'}
                    </p>

                    <p>
                      <strong>Priority:</strong> {complaint.priority}
                    </p>

                    <p>
                      <strong>Department:</strong>{' '}
                      {complaint.department_name || 'Not Assigned'}
                    </p>

                    <p>
                      <strong>Field Worker:</strong>{' '}
                      {complaint.assigned_worker?.name || 'Not Assigned'}
                    </p>

                  </div>

                  {complaint.image_urls?.map((url, index) => (
                    <img
                      key={`${ref}-${index}`}
                      src={getImageUrl(url)}
                      alt="Reported civic issue"
                      className="admin-complaint-photo"
                    />
                  ))}

                  {/* VERIFY / REJECT */}
                  {complaint.status === 'Pending' && (
                    <div className="admin-assignment">
                      <h4>Verify Complaint</h4>

                      <button
                        disabled={isBusy}
                        onClick={() => handleVerification(complaint, 'verify')}
                      >
                        Verify Complaint
                      </button>

                      <button
                        disabled={isBusy}
                        onClick={() => handleVerification(complaint, 'reject')}
                      >
                        Reject Complaint
                      </button>
                    </div>
                  )}

                  {/* ASSIGN WORKER */}
                  {(complaint.status === 'Verified' ||
                    complaint.status === 'Assigned') && (
                    <div className="admin-assignment">

                      <h4>
                        {complaint.status === 'Assigned'
                          ? 'Reassign Complaint'
                          : 'Assign Complaint'}
                      </h4>

                      <select
                        value={selected.department || ''}
                        disabled={isBusy}
                        onChange={e => updateAssignment(
                          ref,
                          'department',
                          e.target.value
                        )}
                      >
                        <option value="">Select Department</option>

                        {departments.map(department => (
                          <option
                            key={getId(department)}
                            value={getId(department)}
                          >
                            {department.department_name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selected.worker || ''}
                        disabled={!selected.department || isBusy}
                        onChange={e => updateAssignment(
                          ref,
                          'worker',
                          e.target.value
                        )}
                      >
                        <option value="">Select Field Worker</option>

                        {availableWorkers.map(worker => (
                          <option
                            key={getId(worker)}
                            value={getId(worker)}
                          >
                            {worker.name} ({worker.email})
                          </option>
                        ))}
                      </select>

                      <button
                        disabled={isBusy}
                        onClick={() => handleAssignment(complaint)}
                      >
                        Assign Complaint
                      </button>

                    </div>
                  )}

                  {/* FINAL RESOLUTION */}
                  {complaint.status === 'Resolution Pending' && (
                    <div className="admin-assignment">

                      <h4>Verify Completed Work</h4>

                      {complaint.completion_image_urls?.map((url, index) => (
                        <img
                          key={`${ref}-completion-${index}`}
                          src={getImageUrl(url)}
                          alt="Completion evidence"
                          className="admin-complaint-photo"
                        />
                      ))}

                      <button
                        disabled={isBusy}
                        onClick={() => handleResolution(complaint, 'approve')}
                      >
                        Approve & Resolve
                      </button>

                      <button
                        disabled={isBusy}
                        onClick={() => handleResolution(complaint, 'rework')}
                      >
                        Request Rework
                      </button>

                    </div>
                  )}

                </div>
              )
            })}

          </section>
        )}

        {/* OPERATIONS PERSONNEL */}
        {activeSection === 'workers' && (

          <section className="admin-complaints">

            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              flexWrap: 'wrap',
              marginBottom: '24px'
            }}>
              <div>
                <h2>Operations Personnel</h2>
                <p>Manage field workers and their assigned departments.</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowWorkerForm(!showWorkerForm)
                  setWorkerMessage('')
                }}
              >
                {showWorkerForm ? 'Cancel' : '+ Add Worker'}
              </button>
            </div>

            {/* ADD WORKER FORM */}
            {showWorkerForm && (
              <form
                className="admin-assignment"
                onSubmit={handleCreateWorker}
              >

                <h3>Create Worker Account</h3>

                <div>
                  <label>Full Name *</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="Enter worker name"
                    value={newWorker.name}
                    onChange={handleWorkerInput}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </div>

                <div>
                  <label>Email Address *</label>
                  <input
                    type="email"
                    name="email"
                    placeholder="Enter email address"
                    value={newWorker.email}
                    onChange={handleWorkerInput}
                    required
                  />
                </div>

                <div>
                  <label>Password *</label>
                  <input
                    type="password"
                    name="password"
                    placeholder="Create a password (minimum 6 characters)"
                    value={newWorker.password}
                    onChange={handleWorkerInput}
                    required
                    minLength={6}
                    maxLength={128}
                  />
                </div>

                <div>
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="Enter phone number"
                    value={newWorker.phone}
                    onChange={handleWorkerInput}
                    maxLength={15}
                  />
                </div>

                <div>
                  <label>Assign Department *</label>

                  <select
                    name="department_id"
                    value={newWorker.department_id}
                    onChange={handleWorkerInput}
                    required
                  >
                    <option value="">Select Department</option>

                    {departments.map(department => (
                      <option
                        key={getId(department)}
                        value={getId(department)}
                      >
                        {department.department_name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={creatingWorker || loading}
                >
                  {creatingWorker
                    ? 'Creating Account...'
                    : 'Create Worker Account'}
                </button>

                {workerMessage && (
                  <p role="status">{workerMessage}</p>
                )}

              </form>
            )}

            {/* WORKER LIST */}
            <h3>Registered Personnel</h3>

            {loading ? (
              <p className="admin-empty">Loading workers...</p>
            ) : workers.length === 0 ? (
              <p className="admin-empty">
                No field workers registered yet.
              </p>
            ) : (
              workers.map(worker => (
                <div
                  className="admin-complaint-card"
                  key={getId(worker)}
                >
                  <h3>👷 {worker.name}</h3>

                  <p>
                    <strong>Email:</strong> {worker.email}
                  </p>

                  <p>
                    <strong>Department:</strong>{' '}
                    {worker.department_name || 'Not assigned'}
                  </p>

                  <p>
                    <strong>Role:</strong> Operations Personnel
                  </p>

                  <p>
                    <strong>Active Tasks:</strong> {worker.open_tasks ?? 0}
                  </p>
                </div>
              ))
            )}

          </section>
        )}

      </main>
    </div>
  )
}

export default AdminDashboard
