
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';

const API_BASE_URL = 'http://127.0.0.1:5000';

function getLoggedInUser() {
  try {
    return JSON.parse(localStorage.getItem('loggedInUser')) || {};
  } catch {
    return {};
  }
}

function formatDate(dateValue) {
  if (!dateValue) return 'Date unavailable';

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getLocation(location) {
  if (typeof location === 'string') {
    return location;
  }

  return location?.address || 'Location unavailable';
}

function getImageUrl(imagePath) {
  if (!imagePath) return '';

  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }

  return `${API_BASE_URL}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`;
}

function MyComplaints() {
  const navigate = useNavigate();
  const user = getLoggedInUser();

  const [complaints, setComplaints] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Feedback states
  const [feedbackByComplaint, setFeedbackByComplaint] = useState({});
  const [activeFeedbackId, setActiveFeedbackId] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');

  // Edit and delete states
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  // No-progress report states
  const [activeNoProgressId, setActiveNoProgressId] = useState(null);
  const [noProgressDescription, setNoProgressDescription] = useState('');
  const [noProgressLoading, setNoProgressLoading] = useState(false);
  const [noProgressError, setNoProgressError] = useState('');
  const [reportedComplaintIds, setReportedComplaintIds] = useState([]);

  async function loadComplaints() {
    if (!localStorage.getItem('accessToken')) {
      navigate('/login');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const response = await apiRequest('/complaints/my');
      const items = response.data.items || [];

      setComplaints(items);

      const resolvedComplaints = items.filter(
        (complaint) => complaint.status === 'Resolved'
      );

      const feedbackResults = await Promise.all(
        resolvedComplaints.map(async (complaint) => {
          const id = complaint.complaint_id || complaint._id;

          try {
            const feedbackResponse = await apiRequest(
              `/complaints/${encodeURIComponent(id)}/feedback`
            );

            return [id, feedbackResponse.data];
          } catch {
            return [id, null];
          }
        })
      );

      setFeedbackByComplaint(
        Object.fromEntries(
          feedbackResults.filter(([, feedback]) => feedback)
        )
      );
    } catch (err) {
      setError(err.message || 'Could not load your complaints.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadComplaints();
  }, [navigate]);

  async function handleDelete(complaintId, title) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(complaintId);
      setDeleteError('');

      await apiRequest(
        `/complaints/${encodeURIComponent(complaintId)}`,
        {
          method: 'DELETE',
        }
      );

      setComplaints((previous) =>
        previous.filter(
          (complaint) =>
            (complaint.complaint_id || complaint._id) !== complaintId
        )
      );

      setFeedbackByComplaint((previous) => {
        const updated = { ...previous };
        delete updated[complaintId];
        return updated;
      });

      if (activeFeedbackId === complaintId) {
        cancelFeedback();
      }

      alert('Complaint deleted successfully!');
    } catch (err) {
      setDeleteError(err.message || 'Unable to delete complaint.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleFeedbackSubmit(complaintId) {
    if (!rating) {
      setFeedbackError('Please select a star rating.');
      return;
    }

    try {
      setFeedbackLoading(true);
      setFeedbackError('');

      const response = await apiRequest(
        `/complaints/${encodeURIComponent(complaintId)}/feedback`,
        {
          method: 'POST',
          body: JSON.stringify({
            rating,
            comment: comment.trim(),
          }),
        }
      );

      setFeedbackByComplaint((previous) => ({
        ...previous,
        [complaintId]: response.data,
      }));

      setActiveFeedbackId(null);
      setRating(0);
      setComment('');

      alert('Thank you for your feedback!');
    } catch (err) {
      setFeedbackError(err.message || 'Unable to submit feedback.');
    } finally {
      setFeedbackLoading(false);
    }
  }

  function openFeedback(complaintId) {
    setActiveFeedbackId(complaintId);
    setRating(0);
    setComment('');
    setFeedbackError('');
  }

  function cancelFeedback() {
    setActiveFeedbackId(null);
    setRating(0);
    setComment('');
    setFeedbackError('');
  }

  // No-progress report functions
  function openNoProgressForm(complaintId) {
    setActiveNoProgressId(complaintId);
    setNoProgressDescription('');
    setNoProgressError('');
  }

  function cancelNoProgressForm() {
    setActiveNoProgressId(null);
    setNoProgressDescription('');
    setNoProgressError('');
  }

  async function handleNoProgressSubmit(complaintId) {
    const description = noProgressDescription.trim();

    if (description.length < 10) {
      setNoProgressError(
        'Please explain the lack of progress in at least 10 characters.'
      );
      return;
    }

    try {
      setNoProgressLoading(true);
      setNoProgressError('');

      await apiRequest(
        `/complaints/${encodeURIComponent(complaintId)}/no-progress`,
        {
          method: 'POST',
          body: JSON.stringify({ description }),
        }
      );

      setReportedComplaintIds((previous) => [
        ...previous,
        complaintId,
      ]);

      cancelNoProgressForm();

      alert(
        'Your no-progress report has been submitted successfully. The administration will review it.'
      );
    } catch (err) {
      setNoProgressError(
        err.message || 'Unable to submit your no-progress report.'
      );
    } finally {
      setNoProgressLoading(false);
    }
  }

  // Search and status filtering
  const filteredComplaints = complaints.filter((complaint) => {
    const location = getLocation(complaint.location);

    const matchesSearch =
      complaint.title?.toLowerCase().includes(search.toLowerCase()) ||
      location.toLowerCase().includes(search.toLowerCase()) ||
      complaint.category?.toLowerCase().includes(search.toLowerCase()) ||
      complaint.complaint_id?.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filter === 'All' || complaint.status === filter;

    return matchesSearch && matchesFilter;
  });

  // Summary counts
  const pending = complaints.filter(
    (c) => c.status === 'Pending'
  ).length;

  const inProgress = complaints.filter(
    (c) => c.status === 'In Progress'
  ).length;

  const resolved = complaints.filter(
    (c) => c.status === 'Resolved'
  ).length;

  return (
    <div className="urban-dashboard">

      {/* SIDEBAR */}
      <aside className="urban-sidebar">

        <div className="urban-brand">
          <span className="brand-symbol">✦</span>
          <span>
            FixMyCity<span className="brand-highlight">.</span>
          </span>
        </div>

        <div className="sidebar-caption">WORKSPACE</div>

        <Link to="/dashboard" className="urban-nav">
          <span>▦</span> Dashboard
        </Link>

        <Link to="/complaint" className="urban-nav">
          <span>＋</span> Report an Issue
        </Link>

        <Link to="/my-complaints" className="urban-nav active">
          <span>▤</span> My Complaints
        </Link>

        <div className="urban-sidebar-bottom">

          <div className="sidebar-user">
            <div className="urban-avatar">
              {user.name?.charAt(0).toUpperCase() || 'C'}
            </div>

            <div>
              <strong>{user.name || 'Citizen'}</strong>
              <small>Citizen Account</small>
            </div>
          </div>

          <button
            className="urban-logout"
            onClick={() => {
              localStorage.removeItem('loggedInUser');
              localStorage.removeItem('accessToken');
              navigate('/login');
            }}
          >
            ↪ Logout
          </button>

        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="urban-main">

        <header className="urban-header">

          <div>
            <span className="urban-eyebrow">
              CITIZEN PORTAL / REPORTS
            </span>

            <h2>My Complaints</h2>

            <p>
              View and track your submitted civic issues.
            </p>
          </div>

          <Link
            to="/complaint"
            className="urban-header-button"
          >
            + Report New Issue
          </Link>

        </header>

        {/* SUMMARY CARDS */}
        <section className="urban-stats">

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Total Reports</span>
              <span className="urban-stat-icon cyan">▤</span>
            </div>

            <h2>{complaints.length}</h2>
            <p>All your complaints</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Pending</span>
              <span className="urban-stat-icon yellow">◷</span>
            </div>

            <h2>{pending}</h2>
            <p>Waiting for action</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>In Progress</span>
              <span className="urban-stat-icon purple">⚙</span>
            </div>

            <h2>{inProgress}</h2>
            <p>Being handled</p>
          </div>

          <div className="urban-stat-card">
            <div className="urban-stat-top">
              <span>Resolved</span>
              <span className="urban-stat-icon green">✓</span>
            </div>

            <h2>{resolved}</h2>
            <p>Successfully completed</p>
          </div>

        </section>

        {/* COMPLAINT LIST */}
        <section className="urban-recent">

          <div className="urban-section-header">
            <div>
              <span className="urban-eyebrow">YOUR ACTIVITY</span>
              <h2>All Submitted Reports</h2>
              <p>Search and filter your civic complaints.</p>
            </div>
          </div>

          <div className="complaint-toolbar">

            <input
              type="text"
              placeholder="Search by title, category or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="complaint-search"
            />

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="complaint-filter"
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Verified">Verified</option>
              <option value="Assigned">Assigned</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolution Pending">Resolution Pending</option>
              <option value="Resolved">Resolved</option>
              <option value="Rejected">Rejected</option>
            </select>

          </div>

          {loading && (
            <div className="urban-empty">
              <h3>Loading your complaints...</h3>
              <p>Please wait while we retrieve your reports.</p>
            </div>
          )}

          {!loading && error && (
            <div className="urban-empty">
              <h3>Unable to load complaints</h3>
              <p>{error}</p>

              <button
                className="urban-primary-button"
                onClick={loadComplaints}
              >
                Try Again
              </button>
            </div>
          )}

          {!loading && !error && filteredComplaints.length === 0 && (
            <div className="urban-empty">
              <div className="empty-icon">▤</div>

              <h3>
                {complaints.length === 0
                  ? 'No complaints submitted yet'
                  : 'No matching complaints found'}
              </h3>

              <p>
                {complaints.length === 0
                  ? 'Report your first civic issue and help improve your city.'
                  : 'Try changing your search or status filter.'}
              </p>

              {complaints.length === 0 && (
                <Link
                  to="/complaint"
                  className="urban-primary-button"
                >
                  + Create Your First Report
                </Link>
              )}
            </div>
          )}

          {!loading && !error && filteredComplaints.length > 0 && (
            <div className="professional-complaint-grid">

              {filteredComplaints.map((complaint) => {
                const imageUrl = complaint.image_urls?.[0];
                const complaintId = complaint.complaint_id || complaint._id;

                const existingFeedback = feedbackByComplaint[complaintId];
                const isFeedbackOpen = activeFeedbackId === complaintId;
                const canEditOrDelete = complaint.status === 'Pending';

                const canReportNoProgress =
                  complaint.status === 'In Progress';

                const isNoProgressFormOpen =
                  activeNoProgressId === complaintId;

                const hasReportedNoProgress =
                  reportedComplaintIds.includes(complaintId);

                return (
                  <article
                    className="professional-complaint-card"
                    key={complaintId}
                  >

                    {imageUrl && (
                      <img
                        src={getImageUrl(imageUrl)}
                        alt={complaint.title}
                        className="professional-complaint-image"
                      />
                    )}

                    <div className="professional-card-content">

                      <div className="professional-card-top">

                        <span className="complaint-category">
                          {complaint.category}
                        </span>

                        <span
                          className={`urban-status ${complaint.status?.toLowerCase().replace(/\s+/g, '-')}`}
                        >
                          {complaint.status}
                        </span>

                      </div>

                      <h3>{complaint.title}</h3>

                      {complaint.subcategory && (
                        <p className="complaint-description">
                          {complaint.subcategory}
                        </p>
                      )}

                      <p className="complaint-description">
                        {complaint.description}
                      </p>

                      <div className="complaint-details">

                        <p>
                          ⌖ {getLocation(complaint.location)}
                        </p>

                        <p>
                          ▦ {formatDate(complaint.created_at)}
                        </p>

                        <p>
                          Priority: {complaint.priority || 'Medium'}
                        </p>

                        {complaint.department_name && (
                          <p>
                            Department: {complaint.department_name}
                          </p>
                        )}

                      </div>

                      <div className="complaint-id">
                        Complaint ID: #{complaint.complaint_id || complaintId}
                      </div>

                      {/* EDIT AND DELETE */}
                      {canEditOrDelete && (
                        <div
                          style={{
                            display: 'flex',
                            gap: '10px',
                            marginTop: '14px',
                            flexWrap: 'wrap',
                          }}
                        >

                          <button
                            type="button"
                            className="urban-primary-button"
                            onClick={() =>
                              navigate(`/edit-complaint/${encodeURIComponent(complaintId)}`)
                            }
                          >
                            ✎ Edit Complaint
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === complaintId}
                            onClick={() =>
                              handleDelete(complaintId, complaint.title)
                            }
                            style={{
                              background: '#fee2e2',
                              color: '#b91c1c',
                              border: '1px solid #fecaca',
                              borderRadius: '8px',
                              padding: '10px 14px',
                              cursor: deletingId === complaintId ? 'not-allowed' : 'pointer',
                              opacity: deletingId === complaintId ? 0.6 : 1,
                            }}
                          >
                            {deletingId === complaintId
                              ? 'Deleting...'
                              : '✕ Delete Complaint'}
                          </button>

                        </div>
                      )}

                      {deleteError && deletingId === null && (
                        <p style={{
                          color: '#dc2626',
                          fontSize: '13px',
                          marginTop: '8px',
                        }}>
                          {deleteError}
                        </p>
                      )}

                      {/* NO-PROGRESS REPORT */}
                      {canReportNoProgress && (
                        <div
                          style={{
                            marginTop: '18px',
                            paddingTop: '16px',
                            borderTop: '1px solid #e2e8f0',
                          }}
                        >

                          {hasReportedNoProgress ? (

                            <p style={{
                              color: '#15803d',
                              fontWeight: '600',
                              fontSize: '14px',
                            }}>
                              ✓ No-progress report submitted
                            </p>

                          ) : (

                            <>
                              {!isNoProgressFormOpen ? (

                                <button
                                  type="button"
                                  onClick={() => openNoProgressForm(complaintId)}
                                  style={{
                                    background: '#fff7ed',
                                    color: '#c2410c',
                                    border: '1px solid #fed7aa',
                                    borderRadius: '8px',
                                    padding: '10px 14px',
                                    cursor: 'pointer',
                                    fontWeight: '600',
                                  }}
                                >
                                  ⚠ Report No Progress
                                </button>

                              ) : (

                                <div>

                                  <h4 style={{ marginBottom: '8px' }}>
                                    Report lack of progress
                                  </h4>

                                  <p style={{
                                    fontSize: '13px',
                                    color: '#64748b',
                                    marginBottom: '10px',
                                  }}>
                                    Explain why you believe no actual work has been done on this complaint.
                                  </p>

                                  <textarea
                                    rows={4}
                                    maxLength={1000}
                                    placeholder="Describe the lack of progress..."
                                    value={noProgressDescription}
                                    onChange={(e) =>
                                      setNoProgressDescription(e.target.value)
                                    }
                                    disabled={noProgressLoading}
                                    style={{
                                      width: '100%',
                                      padding: '10px',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '8px',
                                      resize: 'vertical',
                                      font: 'inherit',
                                      boxSizing: 'border-box',
                                    }}
                                  />

                                  <p style={{
                                    fontSize: '12px',
                                    color: '#64748b',
                                  }}>
                                    {noProgressDescription.length}/1000 characters
                                  </p>

                                  {noProgressError && (
                                    <p style={{
                                      color: '#dc2626',
                                      fontSize: '13px',
                                    }}>
                                      {noProgressError}
                                    </p>
                                  )}

                                  <div style={{
                                    display: 'flex',
                                    gap: '10px',
                                    marginTop: '10px',
                                    flexWrap: 'wrap',
                                  }}>

                                    <button
                                      type="button"
                                      className="urban-primary-button"
                                      disabled={noProgressLoading}
                                      onClick={() =>
                                        handleNoProgressSubmit(complaintId)
                                      }
                                    >
                                      {noProgressLoading
                                        ? 'Submitting...'
                                        : 'Submit Report'}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={cancelNoProgressForm}
                                      disabled={noProgressLoading}
                                    >
                                      Cancel
                                    </button>

                                  </div>

                                </div>

                              )}
                            </>

                          )}

                        </div>
                      )}

                      {/* FEEDBACK SECTION */}
                      {complaint.status === 'Resolved' && (
                        <div
                          className="complaint-feedback"
                          style={{
                            marginTop: '18px',
                            paddingTop: '16px',
                            borderTop: '1px solid #e2e8f0',
                          }}
                        >

                          {existingFeedback ? (

                            <div>
                              <strong style={{ color: '#15803d' }}>
                                ✓ Feedback Submitted
                              </strong>

                              <div
                                style={{
                                  fontSize: '22px',
                                  color: '#eab308',
                                  marginTop: '8px',
                                }}
                              >
                                {'★'.repeat(existingFeedback.rating)}
                                {'☆'.repeat(5 - existingFeedback.rating)}
                              </div>

                              {existingFeedback.comment && (
                                <p style={{ marginTop: '6px' }}>
                                  {existingFeedback.comment}
                                </p>
                              )}
                            </div>

                          ) : (

                            <>
                              {!isFeedbackOpen ? (

                                <button
                                  type="button"
                                  className="urban-primary-button"
                                  onClick={() => openFeedback(complaintId)}
                                >
                                  ★ Give Feedback
                                </button>

                              ) : (

                                <div>

                                  <h4 style={{ marginBottom: '8px' }}>
                                    Rate the resolution
                                  </h4>

                                  <div
                                    style={{
                                      display: 'flex',
                                      gap: '8px',
                                      marginBottom: '12px',
                                    }}
                                  >
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <button
                                        key={star}
                                        type="button"
                                        aria-label={`Rate ${star} out of 5`}
                                        onClick={() => setRating(star)}
                                        style={{
                                          border: 'none',
                                          background: 'transparent',
                                          cursor: 'pointer',
                                          fontSize: '30px',
                                          color: star <= rating ? '#eab308' : '#cbd5e1',
                                          padding: '0',
                                        }}
                                      >
                                        ★
                                      </button>
                                    ))}
                                  </div>

                                  <textarea
                                    rows={3}
                                    maxLength={500}
                                    placeholder="Share your experience (optional)..."
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    style={{
                                      width: '100%',
                                      padding: '10px',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '8px',
                                      resize: 'vertical',
                                      font: 'inherit',
                                      boxSizing: 'border-box',
                                    }}
                                  />

                                  <p style={{ fontSize: '12px', color: '#64748b' }}>
                                    {comment.length}/500 characters
                                  </p>

                                  {feedbackError && (
                                    <p style={{ color: '#dc2626', fontSize: '13px' }}>
                                      {feedbackError}
                                    </p>
                                  )}

                                  <div
                                    style={{
                                      display: 'flex',
                                      gap: '10px',
                                      marginTop: '10px',
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="urban-primary-button"
                                      disabled={feedbackLoading}
                                      onClick={() => handleFeedbackSubmit(complaintId)}
                                    >
                                      {feedbackLoading ? 'Submitting...' : 'Submit Feedback'}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={cancelFeedback}
                                      disabled={feedbackLoading}
                                    >
                                      Cancel
                                    </button>
                                  </div>

                                </div>

                              )}
                            </>

                          )}

                        </div>
                      )}

                    </div>

                  </article>
                );
              })}

            </div>
          )}

        </section>

        <footer className="urban-footer">
          <span>© 2026 FixMyCity – UrbanPulse</span>
          <span>Building Better Cities Together ✦</span>
        </footer>

      </main>

    </div>
  );
}

export default MyComplaints;
