
import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { apiRequest } from '../api';

function getLoggedInUser() {
  try {
    return JSON.parse(localStorage.getItem('loggedInUser')) || {};
  } catch {
    return {};
  }
}

function Complaint() {
  const navigate = useNavigate();
  const user = getLoggedInUser();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');

  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState({});

  const [loading, setLoading] = useState(false);

  // Load complaint categories from the backend
  useEffect(() => {
    async function loadCategories() {
      try {
        const response = await apiRequest('/categories');

        setCategories(response.data.categories || []);
        setSubcategories(response.data.subcategories || {});
      } catch (error) {
        alert('Could not load complaint categories: ' + error.message);
      }
    }

    loadCategories();
  }, []);

  // Clean up the temporary image preview URL
  useEffect(() => {
    return () => {
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  // Handle photo selection
  function handlePhotoChange(e) {
    const file = e.target.files[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image.');
      e.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('Please select an image smaller than 2 MB.');
      e.target.value = '';
      return;
    }

    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  // Remove selected photo
  function removePhoto() {
    setPhoto(null);
    setPhotoPreview('');

    const fileInput = document.getElementById('complaint-photo');

    if (fileInput) {
      fileInput.value = '';
    }
  }

  // Submit complaint to Flask backend
  async function handleSubmit(e) {
    e.preventDefault();

    if (!localStorage.getItem('accessToken')) {
      alert('Please log in before submitting a complaint.');
      navigate('/login');
      return;
    }

    if (
      !title.trim() ||
      !category ||
      !location.trim() ||
      !description.trim()
    ) {
      alert('Please fill in all required fields.');
      return;
    }

    if (subcategories[category]?.length > 0 && !subcategory) {
      alert('Please select an issue subcategory.');
      return;
    }

    const formData = new FormData();

    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('address', location.trim());
    formData.append('description', description.trim());

    if (subcategory) {
      formData.append('subcategory', subcategory);
    }

    if (photo) {
      formData.append('images', photo);
    }

    try {
      setLoading(true);

      await apiRequest('/complaints', {
        method: 'POST',
        body: formData,
      });

      alert('Complaint submitted successfully!');

      navigate('/my-complaints');
    } catch (error) {
      alert('Complaint submission failed: ' + error.message);
    } finally {
      setLoading(false);
    }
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

        <Link to="/dashboard" className="urban-nav">
          <span>▦</span> Dashboard
        </Link>

        <Link to="/complaint" className="urban-nav active">
          <span>＋</span> Report an Issue
        </Link>

        <Link to="/my-complaints" className="urban-nav">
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
              CITIZEN PORTAL / NEW REPORT
            </span>

            <h2>Report an Issue</h2>

            <p>
              Help improve your neighbourhood by reporting civic problems.
            </p>
          </div>

          <Link to="/my-complaints" className="urban-header-button">
            View My Reports →
          </Link>

        </header>

        {/* FORM INTRODUCTION */}

        <section className="complaint-intro">

          <div>
            <span className="welcome-label">
              ✦ MAKE YOUR CITY BETTER
            </span>

            <h1>Every Report Makes a Difference.</h1>

            <p>
              Provide accurate information about the issue.
              Our goal is to help bring attention to problems
              in your neighbourhood.
            </p>
          </div>

          <div className="complaint-intro-icon">
            📍
          </div>

        </section>

        {/* COMPLAINT FORM */}

        <section className="professional-form-container">

          <div className="professional-form-heading">

            <div>
              <span className="urban-eyebrow">COMPLAINT DETAILS</span>
              <h2>Issue Information</h2>
              <p>Fields marked with * are required.</p>
            </div>

            <span className="form-step">STEP 01 / 01</span>

          </div>

          <form onSubmit={handleSubmit}>

            {/* BASIC INFORMATION */}

            <div className="form-section-title">
              <span>01</span>
              <h3>Basic Information</h3>
            </div>

            <div className="professional-form-grid">

              <div className="professional-form-group full-width">

                <label>Complaint Title *</label>

                <input
                  type="text"
                  placeholder="Example: Large pothole near main road"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={150}
                  required
                />

                <small>
                  Give your complaint a short and clear title.
                </small>

              </div>

              <div className="professional-form-group full-width">

                <label>Issue Category *</label>

                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setSubcategory('');
                  }}
                  required
                >
                  <option value="">Choose an issue category</option>

                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}

                </select>

                <small>
                  Select the category that best describes the issue.
                </small>

              </div>

              {subcategories[category]?.length > 0 && (
                <div className="professional-form-group full-width">

                  <label>Issue Subcategory *</label>

                  <select
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    required
                  >
                    <option value="">Choose a subcategory</option>

                    {subcategories[category].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}

                  </select>

                </div>
              )}

            </div>

            {/* LOCATION */}

            <div className="form-section-title">
              <span>02</span>
              <h3>Issue Location</h3>
            </div>

            <div className="professional-form-group">

              <label>Location *</label>

              <input
                type="text"
                placeholder="Enter street, area or landmark"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={300}
                required
              />

              <small>
                Provide a specific location so the issue can be identified.
              </small>

            </div>

            {/* DESCRIPTION */}

            <div className="form-section-title">
              <span>03</span>
              <h3>Describe the Problem</h3>
            </div>

            <div className="professional-form-group">

              <label>Description *</label>

              <textarea
                placeholder="Explain what happened, where it happened and how it affects people..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows="5"
                maxLength={2000}
                required
              />

              <small>
                {description.length}/2000 characters
              </small>

            </div>

            {/* PHOTO UPLOAD */}

            <div className="form-section-title">
              <span>04</span>
              <h3>Attach Supporting Photo</h3>
            </div>

            <div className="professional-form-group">

              <label>Upload Issue Photo</label>

              <div className="photo-upload-area">

                <div className="upload-icon">⇧</div>

                <h3>Upload an image</h3>

                <p>
                  Choose a photo that clearly shows the issue.
                </p>

                <input
                  id="complaint-photo"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                />

                <small>
                  Supported images · Maximum size 2 MB
                </small>

              </div>

              {photoPreview && (

                <div className="photo-preview-container">

                  <img
                    src={photoPreview}
                    alt="Complaint preview"
                    className="complaint-photo-preview"
                  />

                  <button
                    type="button"
                    onClick={removePhoto}
                    className="remove-photo-button"
                  >
                    ✕ Remove Photo
                  </button>

                </div>

              )}

            </div>

            {/* SUBMIT */}

            <div className="professional-form-actions">

              <Link
                to="/dashboard"
                className="form-cancel-button"
              >
                Cancel
              </Link>

              <button
                type="submit"
                className="form-submit-button"
                disabled={loading}
              >
                {loading ? 'Submitting...' : 'Submit Complaint ↗'}
              </button>

            </div>

          </form>

        </section>

        <footer className="urban-footer">
          <span>© 2026 FixMyCity – UrbanPulse</span>
          <span>Building Better Cities Together ✦</span>
        </footer>

      </main>

    </div>
  );
}

export default Complaint;
