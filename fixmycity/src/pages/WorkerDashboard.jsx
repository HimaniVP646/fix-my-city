
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from '../api'

const API_SERVER = 'http://127.0.0.1:5000'

function getImageUrl(url) {
  if (!url) return ''
  return url.startsWith('http') ? url : `${API_SERVER}${url}`
}

function WorkerDashboard() {
  const navigate = useNavigate()

  const [user] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('loggedInUser'))
    } catch {
      return null
    }
  })

  const [complaints, setComplaints] = useState([])
  const [remarks, setRemarks] = useState({})
  const [resolutionPhotos, setResolutionPhotos] = useState({})
  const [photoPreviews, setPhotoPreviews] = useState({})

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState('')

  // Fetch only this worker's tasks from the backend
  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const response = await apiRequest('/worker/tasks?limit=100')

      setComplaints(response.data.items || [])

    } catch (err) {
      setError(err.message || 'Unable to load your assigned tasks.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user?.role === 'worker') {
      fetchTasks()
    } else {
      setLoading(false)
    }
  }, [user, fetchTasks])

  // Only tasks assigned to this worker are returned by the backend
  const myTasks = complaints

  const total = myTasks.length

  const pending = myTasks.filter(
    task => task.status === 'Assigned'
  ).length

  const inProgress = myTasks.filter(
    task => task.status === 'In Progress'
  ).length

  const awaitingVerification = myTasks.filter(
    task => task.status === 'Resolution Pending'
  ).length

  // Logout
  function handleLogout() {
    localStorage.removeItem('loggedInUser')
    localStorage.removeItem('accessToken')
    navigate('/login')
  }

  // Handle completion photo selection
  function handlePhotoChange(taskId, event) {
    const file = event.target.files?.[0]

    if (!file) return

    if (!file.type.startsWith('image/')) {
      alert('Please select an image.')
      event.target.value = ''
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('Image size must be below 2MB.')
      event.target.value = ''
      return
    }

    if (photoPreviews[taskId]) {
      URL.revokeObjectURL(photoPreviews[taskId])
    }

    setResolutionPhotos(previous => ({
      ...previous,
      [taskId]: file
    }))

    setPhotoPreviews(previous => ({
      ...previous,
      [taskId]: URL.createObjectURL(file)
    }))
  }

  // Start assigned work
  async function startWork(task) {
    const ref = task.complaint_id || task.id

    try {
      setActionLoading(ref)

      await apiRequest(
        `/worker/tasks/${encodeURIComponent(ref)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'In Progress',
            remarks: 'Work started'
          })
        }
      )

      alert('Work started successfully!')

      await fetchTasks()

    } catch (err) {
      alert(err.message || 'Unable to start work.')
    } finally {
      setActionLoading('')
    }
  }

  // Add a progress update while work is in progress
  async function addProgress(task) {
    const ref = task.complaint_id || task.id
    const taskRemarks = (remarks[ref] || '').trim()

    if (taskRemarks.length < 3) {
      alert('Please enter progress remarks of at least 3 characters.')
      return
    }

    try {
      setActionLoading(ref)

      const formData = new FormData()

      formData.append('remarks', taskRemarks)

      if (resolutionPhotos[ref]) {
        formData.append('images', resolutionPhotos[ref])
      }

      await apiRequest(
        `/worker/tasks/${encodeURIComponent(ref)}/progress`,
        {
          method: 'POST',
          body: formData
        }
      )

      alert('Progress update added successfully!')

      setRemarks(previous => ({
        ...previous,
        [ref]: ''
      }))

      clearSelectedPhoto(ref)

      await fetchTasks()

    } catch (err) {
      alert(err.message || 'Unable to add progress update.')
    } finally {
      setActionLoading('')
    }
  }

  // Remove selected photo after successful upload
  function clearSelectedPhoto(ref) {
    if (photoPreviews[ref]) {
      URL.revokeObjectURL(photoPreviews[ref])
    }

    setResolutionPhotos(previous => {
      const updated = { ...previous }
      delete updated[ref]
      return updated
    })

    setPhotoPreviews(previous => {
      const updated = { ...previous }
      delete updated[ref]
      return updated
    })
  }

  // Submit completed work for admin verification
  async function submitForVerification(task) {
    const ref = task.complaint_id || task.id
    const taskRemarks = (remarks[ref] || '').trim()

    if (taskRemarks.length < 3) {
      alert('Please enter resolution remarks of at least 3 characters.')
      return
    }

    if (
      !resolutionPhotos[ref] &&
      (!task.completion_image_urls ||
        task.completion_image_urls.length === 0)
    ) {
      alert('Please upload at least one after-repair photo.')
      return
    }

    try {
      setActionLoading(ref)

      const formData = new FormData()

      formData.append('status', 'Resolution Pending')
      formData.append('remarks', taskRemarks)

      if (resolutionPhotos[ref]) {
        formData.append('images', resolutionPhotos[ref])
      }

      await apiRequest(
        `/worker/tasks/${encodeURIComponent(ref)}/status`,
        {
          method: 'PATCH',
          body: formData
        }
      )

      alert('Work submitted successfully for admin verification!')

      setRemarks(previous => ({
        ...previous,
        [ref]: ''
      }))

      clearSelectedPhoto(ref)

      await fetchTasks()

    } catch (err) {
      alert(err.message || 'Unable to submit completed work.')
    } finally {
      setActionLoading('')
    }
  }

  // Access check
  if (!user || user.role !== 'worker') {
    return (
      <div className="worker-access-error">
        <h2>Access Denied</h2>
        <p>Please log in using a Field Worker account.</p>
        <button onClick={() => navigate('/login')}>
          Go to Login
        </button>
      </div>
    )
  }

  return (
    <div className="worker-page">

      {/* Sidebar */}
      <aside className="worker-sidebar">

        <h2>✦ FixMyCity</h2>

        <p className="worker-label">FIELD WORKER PANEL</p>

        <div className="worker-menu active">
          📊 My Dashboard
        </div>

        <div className="worker-menu">
          📋 Assigned Tasks
        </div>

        <div className="worker-user">

          <div className="worker-avatar">👷</div>

          <div>
            <h4>{user.name}</h4>
            <p>Field Worker</p>
          </div>

        </div>

        <button
          className="worker-logout"
          onClick={handleLogout}
        >
          Logout
        </button>

      </aside>

      {/* Main Content */}
      <main className="worker-main">

        <header className="worker-header">

          <div>
            <h1>Field Worker Dashboard</h1>
            <p>Manage your assigned civic maintenance tasks.</p>
          </div>

          <div className="worker-date">
            🟢 Worker Account Active
          </div>

        </header>

        {/* Welcome */}
        <section className="worker-welcome">

          <h2>Hello, {user.name}! 👋</h2>

          <p>
            Your work helps make our city cleaner, safer
            and better. Check your assigned tasks below.
          </p>

        </section>

        {/* Statistics */}
        <section className="worker-stats">

          <div className="worker-stat-card">
            <p>Total Assigned Tasks</p>
            <h2>{loading ? '—' : total}</h2>
          </div>

          <div className="worker-stat-card">
            <p>Assigned</p>
            <h2>{loading ? '—' : pending}</h2>
          </div>

          <div className="worker-stat-card">
            <p>In Progress</p>
            <h2>{loading ? '—' : inProgress}</h2>
          </div>

          <div className="worker-stat-card">
            <p>Awaiting Verification</p>
            <h2>{loading ? '—' : awaitingVerification}</h2>
          </div>

        </section>

        {/* Tasks */}
        <section className="worker-tasks">

          <div className="worker-section-heading">

            <h2>My Assigned Tasks</h2>

            <span>{total} Tasks</span>

          </div>

          {error && (
            <div className="worker-empty">
              <p>{error}</p>
              <button onClick={fetchTasks}>
                Retry
              </button>
            </div>
          )}

          {loading ? (

            <div className="worker-empty">
              <h3>Loading your tasks...</h3>
            </div>

          ) : myTasks.length === 0 && !error ? (

            <div className="worker-empty">

              <div>📋</div>

              <h3>No Tasks Assigned Yet</h3>

              <p>
                When the municipal admin assigns a complaint
                to you, it will appear here.
              </p>

            </div>

          ) : (

            myTasks.map(task => {
              const ref = task.complaint_id || task.id
              const isBusy = actionLoading === ref

              return (

                <div
                  className="worker-task-card"
                  key={ref}
                >

                  <div className="worker-task-top">

                    <div>
                      <h3>{task.title}</h3>
                      <p>Complaint ID: {task.complaint_id || ref}</p>
                    </div>

                    <span className="worker-status">
                      {task.status}
                    </span>

                  </div>

                  <div className="worker-task-details">

                    <p>
                      <strong>Category:</strong> {task.category}
                    </p>

                    {task.subcategory && (
                      <p>
                        <strong>Subcategory:</strong> {task.subcategory}
                      </p>
                    )}

                    <p>
                      <strong>Location:</strong>{' '}
                      {task.location?.address || 'Not provided'}
                    </p>

                    <p>
                      <strong>Description:</strong> {task.description}
                    </p>

                    <p>
                      <strong>Department:</strong>{' '}
                      {task.department_name || 'Not assigned'}
                    </p>

                    <p>
                      <strong>Reported By:</strong>{' '}
                      {task.citizen?.email || 'Not available'}
                    </p>

                    <p>
                      <strong>Priority:</strong> {task.priority || 'Medium'}
                    </p>

                  </div>

                  {/* Original complaint images */}
                  {task.image_urls?.length > 0 && (

                    <div className="worker-reported-images">

                      <p><strong>Reported Issue Photos:</strong></p>

                      {task.image_urls.map((url, index) => (
                        <img
                          key={`${ref}-reported-${index}`}
                          src={getImageUrl(url)}
                          alt="Reported civic issue"
                          className="worker-task-photo"
                        />
                      ))}

                    </div>

                  )}

                  {/* Previously uploaded completion images */}
                  {task.completion_image_urls?.length > 0 && (

                    <div className="worker-reported-images">

                      <p><strong>Uploaded Work Photos:</strong></p>

                      {task.completion_image_urls.map((url, index) => (
                        <img
                          key={`${ref}-completion-${index}`}
                          src={getImageUrl(url)}
                          alt="Work completion evidence"
                          className="resolution-preview"
                        />
                      ))}

                    </div>

                  )}

                  {/* Work Update Section */}
                  {(task.status === 'Assigned' ||
                    task.status === 'In Progress') && (

                    <div className="worker-update">

                      <h4>Update Work Progress</h4>

                      <textarea
                        placeholder="Enter work progress or resolution remarks..."
                        value={remarks[ref] || ''}
                        onChange={e => setRemarks(previous => ({
                          ...previous,
                          [ref]: e.target.value
                        }))}
                      />

                      <div className="resolution-upload">

                        <label>Upload Work Photo (Optional for progress)</label>

                        <input
                          type="file"
                          accept="image/*"
                          onChange={e => handlePhotoChange(ref, e)}
                        />

                        {photoPreviews[ref] && (
                          <img
                            src={photoPreviews[ref]}
                            alt="Selected work photo"
                            className="resolution-preview"
                          />
                        )}

                      </div>

                      <div className="worker-buttons">

                        {task.status === 'Assigned' && (

                          <button
                            className="worker-start-btn"
                            disabled={isBusy}
                            onClick={() => startWork(task)}
                          >
                            {isBusy ? 'Processing...' : 'Start Work'}
                          </button>

                        )}

                        {task.status === 'In Progress' && (

                          <>
                            <button
                              className="worker-start-btn"
                              disabled={isBusy}
                              onClick={() => addProgress(task)}
                            >
                              {isBusy ? 'Processing...' : 'Add Progress Update'}
                            </button>

                            <button
                              className="worker-complete-btn"
                              disabled={isBusy}
                              onClick={() => submitForVerification(task)}
                            >
                              {isBusy ? 'Submitting...' : 'Submit for Verification'}
                            </button>
                          </>

                        )}

                      </div>

                    </div>

                  )}

                  {/* Awaiting admin verification */}
                  {task.status === 'Resolution Pending' && (

                    <div className="worker-success">

                      ✓ Work submitted successfully.

                      <p>
                        Your completed work is awaiting administrator
                        verification.
                      </p>

                    </div>

                  )}

                  {/* Admin-approved resolution */}
                  {task.status === 'Resolved' && (

                    <div className="worker-success">

                      ✓ This complaint has been resolved.

                      <p>
                        The administrator has verified the completed work.
                      </p>

                    </div>

                  )}

                  {/* Rejected complaints */}
                  {task.status === 'Rejected' && (

                    <div className="worker-success">
                      This complaint has been rejected by the administrator.
                    </div>

                  )}

                </div>

              )
            })

          )}

        </section>

      </main>

    </div>
  )
}

export default WorkerDashboard
