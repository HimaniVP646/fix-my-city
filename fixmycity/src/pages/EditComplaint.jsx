
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiRequest } from '../api'

const API_SERVER = 'http://127.0.0.1:5000'

function EditComplaint() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [complaint, setComplaint] = useState(null)
  const [categories, setCategories] = useState([])
  const [subcategories, setSubcategories] = useState({})

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [subcategory, setSubcategory] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')

  const [existingImages, setExistingImages] = useState([])
  const [removedImages, setRemovedImages] = useState([])
  const [newImages, setNewImages] = useState([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadComplaint() {
      try {
        setLoading(true)

        const [complaintResponse, categoryResponse] = await Promise.all([
          apiRequest(`/complaints/${encodeURIComponent(id)}`),
          apiRequest('/categories')
        ])

        const item = complaintResponse.data

        if (item.status !== 'Pending') {
          setError('Only Pending complaints can be edited.')
          return
        }

        setComplaint(item)

        setTitle(item.title || '')
        setCategory(item.category || '')
        setSubcategory(item.subcategory || '')
        setLocation(item.location?.address || '')
        setDescription(item.description || '')

        setExistingImages(item.image_urls || [])

        setCategories(categoryResponse.data?.categories || [])
        setSubcategories(categoryResponse.data?.subcategories || {})
      } catch (err) {
        setError(err.message || 'Unable to load complaint.')
      } finally {
        setLoading(false)
      }
    }

    loadComplaint()
  }, [id])

  const availableSubcategories = subcategories[category] || []

  function handleCategoryChange(value) {
    setCategory(value)
    setSubcategory('')
  }

  function handleImageSelection(e) {
    const selectedFiles = Array.from(e.target.files || [])
    const remainingCount = existingImages.length - removedImages.length
    const availableSlots = 3 - remainingCount - newImages.length

    if (selectedFiles.length > availableSlots) {
      setError(`You can upload a maximum of 3 images in total. You can add ${Math.max(0, availableSlots)} more.`)
      e.target.value = ''
      return
    }

    const invalidFile = selectedFiles.find(file => {
      return !file.type.startsWith('image/') || file.size > 2 * 1024 * 1024
    })

    if (invalidFile) {
      setError('Only image files up to 2 MB each are allowed.')
      e.target.value = ''
      return
    }

    setError('')
    setNewImages(prev => [...prev, ...selectedFiles])
    e.target.value = ''
  }

  function removeExistingImage(imageUrl) {
    setRemovedImages(prev => [...prev, imageUrl])
  }

  function restoreExistingImage(imageUrl) {
    setRemovedImages(prev => prev.filter(url => url !== imageUrl))
  }

  function removeNewImage(index) {
    setNewImages(prev => prev.filter((_, i) => i !== index))
  }

  async function handleUpdate(e) {
    e.preventDefault()
    setError('')

    if (!complaint) {
      setError('Complaint not found.')
      return
    }

    if (title.trim().length < 5) {
      setError('Title must contain at least 5 characters.')
      return
    }

    if (description.trim().length < 10) {
      setError('Description must contain at least 10 characters.')
      return
    }

    if (!category || !location.trim()) {
      setError('Please complete all required fields.')
      return
    }

    if (availableSubcategories.length > 0 && !subcategory) {
      setError('Please select a subcategory.')
      return
    }

    const totalImages =
      existingImages.length - removedImages.length + newImages.length

    if (totalImages > 3) {
      setError('You can upload a maximum of 3 images.')
      return
    }

    const formData = new FormData()

    formData.append('title', title.trim())
    formData.append('category', category)
    formData.append('subcategory', subcategory)
    formData.append('address', location.trim())
    formData.append('description', description.trim())

    if (complaint.location?.latitude != null) {
      formData.append('latitude', complaint.location.latitude)
    }

    if (complaint.location?.longitude != null) {
      formData.append('longitude', complaint.location.longitude)
    }

    formData.append('remove_images', JSON.stringify(removedImages))

    newImages.forEach(file => {
      formData.append('images', file)
    })

    try {
      setSaving(true)

      await apiRequest(`/complaints/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: formData
      })

      alert('Complaint updated successfully!')
      navigate('/my-complaints')
    } catch (err) {
      setError(err.message || 'Unable to update complaint.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Loading complaint...</h2>
        </div>
      </div>
    )
  }

  if (!complaint) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Unable to Edit Complaint</h2>
          <p>{error || 'Complaint not found.'}</p>
          <Link to="/my-complaints">Back to My Complaints</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-container">
      <form className="auth-card" onSubmit={handleUpdate}>
        <h1>Edit Complaint</h1>
        <p>Update your complaint details and photos.</p>

        {error && (
          <p className="auth-error">{error}</p>
        )}

        <label>Complaint Title</label>
        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          maxLength={150}
          required
        />

        <label>Issue Category</label>
        <select
          value={category}
          onChange={e => handleCategoryChange(e.target.value)}
          required
        >
          <option value="">Select Category</option>
          {categories.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        {availableSubcategories.length > 0 && (
          <>
            <label>Subcategory</label>
            <select
              value={subcategory}
              onChange={e => setSubcategory(e.target.value)}
              required
            >
              <option value="">Select Subcategory</option>
              {availableSubcategories.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </>
        )}

        <label>Location</label>
        <input
          type="text"
          value={location}
          onChange={e => setLocation(e.target.value)}
          maxLength={300}
          required
        />

        <label>Description</label>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          rows="4"
          maxLength={2000}
          required
        />

        <div style={{ marginTop: '18px' }}>
          <label>Previously Uploaded Images</label>

          {existingImages.length === 0 ? (
            <p>No images uploaded.</p>
          ) : (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              marginTop: '10px'
            }}>
              {existingImages.map((image, index) => {
                const removed = removedImages.includes(image)

                return (
                  <div key={image} style={{
                    width: '120px',
                    position: 'relative',
                    opacity: removed ? 0.4 : 1
                  }}>
                    <img
                      src={`${API_SERVER}${image}`}
                      alt={`Complaint ${index + 1}`}
                      style={{
                        width: '120px',
                        height: '100px',
                        objectFit: 'cover',
                        borderRadius: '8px'
                      }}
                    />

                    {removed ? (
                      <button
                        type="button"
                        onClick={() => restoreExistingImage(image)}
                        style={{ width: '100%', marginTop: '5px' }}
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeExistingImage(image)}
                        style={{ width: '100%', marginTop: '5px' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div style={{ marginTop: '18px' }}>
          <label>Add New Images (Maximum 3 in total)</label>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageSelection}
          />

          {newImages.map((file, index) => (
            <div
              key={`${file.name}-${index}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '8px',
                gap: '10px'
              }}
            >
              <span>{file.name}</span>
              <button
                type="button"
                onClick={() => removeNewImage(index)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <p style={{ fontSize: '13px', marginTop: '12px' }}>
          Images: {existingImages.length - removedImages.length + newImages.length}/3
        </p>

        <button type="submit" disabled={saving}>
          {saving ? 'Saving Changes...' : 'Update Complaint'}
        </button>

        <Link to="/my-complaints" className="back-link">
          Cancel
        </Link>
      </form>
    </div>
  )
}

export default EditComplaint
