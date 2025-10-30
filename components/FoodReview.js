import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function FoodReview({ user }) {
  const [photos, setPhotos] = useState([]);
  const [reviews, setReviews] = useState({});
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteModalPhoto, setDeleteModalPhoto] = useState(null);
  const [editModalPhoto, setEditModalPhoto] = useState(null);
  const [reviewInput, setReviewInput] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });
  const BUCKET_NAME = 'food-review-photos';

  // Fetch photos
  async function fetchPhotos() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('food_photos')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setPhotos(data || []);
      data?.forEach(photo => fetchReviews(photo.id));
    } catch {
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  }

  // Fetch reviews
  async function fetchReviews(photoId) {
    const { data, error } = await supabase
      .from('food_reviews')
      .select('*')
      .eq('photo_id', photoId)
      .order('created_at', { ascending: false });
    if (!error) setReviews(prev => ({ ...prev, [photoId]: data }));
  }

  useEffect(() => {
    fetchPhotos();
    const channel = supabase
      .channel(`public:food_photos:user=${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_photos', filter: `user_id=eq.${user.id}` },
        () => fetchPhotos()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  // Upload photo
  async function uploadPhoto(e) {
    e.preventDefault();
    if (!file) return alert('Select a file first');
    const fileName = `${Date.now()}_${file.name}`;
    const filePath = `uploads/${user.id}/${fileName}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET_NAME).upload(filePath, file);
    if (uploadError) return alert('Upload failed: ' + uploadError.message);

    const { data, error } = await supabase
      .from('food_photos')
      .insert({ user_id: user.id, name: file.name, path: filePath })
      .select()
      .single();
    if (error) return alert(error.message);

    setPhotos([data, ...photos]);
    setFile(null);
    e.target.reset();
  }

  // Delete photo
  async function deletePhotoConfirmed(photo) {
    await supabase.storage.from(BUCKET_NAME).remove([photo.path]);
    const { error } = await supabase.from('food_photos').delete().eq('id', photo.id);
    if (error) return alert(error.message);
    setPhotos(photos.filter(p => p.id !== photo.id));
    setDeleteModalPhoto(null);
  }

  // Save edit photo
  async function saveEdit(photoId, newName) {
    const { data, error } = await supabase
      .from('food_photos')
      .update({ name: newName })
      .eq('id', photoId)
      .select()
      .single();
    if (error) return alert(error.message);
    setPhotos(photos.map(p => (p.id === data.id ? data : p)));
    setEditModalPhoto(null);
  }

  // Add review
  async function addReview(photoId) {
    const text = reviewInput[photoId];
    if (!text) return alert('Enter review text');
    const { data, error } = await supabase
      .from('food_reviews')
      .insert({ photo_id: photoId, user_id: user.id, review_text: text })
      .select()
      .single();
    if (error) return alert(error.message);
    fetchReviews(photoId);
    setReviewInput(prev => ({ ...prev, [photoId]: '' }));
  }

  // Sorting
  const toggleSort = key =>
    setSortConfig(prev =>
      prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }
    );
  const getArrow = key => (sortConfig.key !== key ? '' : sortConfig.direction === 'asc' ? ' ▲' : ' ▼');

  const sortedPhotos = [...photos].sort((a, b) => {
    const { key, direction } = sortConfig;
    if (key === 'name') return direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
    if (key === 'created_at') return direction === 'asc' ? new Date(a.created_at) - new Date(b.created_at) : new Date(b.created_at) - new Date(a.created_at);
    return 0;
  });

  const filteredPhotos = sortedPhotos.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredPhotos.length / entriesPerPage);
  const paginatedPhotos = filteredPhotos.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);
  const getPublicUrl = path => supabase.storage.from(BUCKET_NAME).getPublicUrl(path).data.publicUrl;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h2>Food Review App</h2>

      <form onSubmit={uploadPhoto} style={{ marginTop: 12 }}>
        <input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} />
        <button type="submit" style={{ marginLeft: 8 }}>Upload</button>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
        <div>
          Show{' '}
          <select
            value={entriesPerPage}
            onChange={e => {
              setEntriesPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
          >
            {[5, 10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
          </select>{' '}
          entries
        </div>
        <div>
          Search:{' '}
          <input
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      {loading ? <p>Loading...</p> : (
        <table style={{ width: '100%', marginTop: 8, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #ccc' }}>
              <th>Preview</th>
              <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>Name{getArrow('name')}</th>
              <th onClick={() => toggleSort('created_at')} style={{ cursor: 'pointer' }}>Uploaded{getArrow('created_at')}</th>
              <th>Reviews</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedPhotos.map(photo => (
              <tr key={photo.id} style={{ borderBottom: '1px solid #eee' }}>
                <td>
                  <img src={getPublicUrl(photo.path)} alt={photo.name} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 4 }} />
                </td>
                <td>{photo.name}</td>
                <td>{new Date(photo.created_at).toLocaleString()}</td>
                <td>
                  <ul>
                    {(reviews[photo.id] || []).map(r => <li key={r.id}>{r.review_text}</li>)}
                  </ul>
                  <input
                    type="text"
                    value={reviewInput[photo.id] || ''}
                    onChange={e => setReviewInput(prev => ({ ...prev, [photo.id]: e.target.value }))}
                    placeholder="Add review"
                  />
                  <button onClick={() => addReview(photo.id)}>Add</button>
                </td>
                <td>
                  <button onClick={() => setEditModalPhoto(photo)}>Rename</button>
                  <button onClick={() => setDeleteModalPhoto(photo)} style={{ marginLeft: 8, color: 'red' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Pagination */}
      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center', gap: 8 }}>
        <button disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>Prev</button>
        <span>Page {currentPage} / {totalPages}</span>
        <button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage(currentPage + 1)}>Next</button>
      </div>

      {/* Delete Modal */}
      {deleteModalPhoto && (
        <div className="modal-overlay">
          <div className="modal">
            <p>Are you sure you want to delete "<strong>{deleteModalPhoto.name}</strong>"?</p>
            <div className="modal-actions">
              <button onClick={() => setDeleteModalPhoto(null)}>Cancel</button>
              <button onClick={() => deletePhotoConfirmed(deleteModalPhoto)} style={{ background: 'red', color: 'white' }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editModalPhoto && (
        <div className="modal-overlay">
          <div className="modal">
            <p>Rename "<strong>{editModalPhoto.name}</strong>"</p>
            <input
              type="text"
              value={editModalPhoto.name}
              onChange={e => setEditModalPhoto({ ...editModalPhoto, name: e.target.value })}
            />
            <div className="modal-actions">
              <button onClick={() => setEditModalPhoto(null)}>Cancel</button>
              <button onClick={() => saveEdit(editModalPhoto.id, editModalPhoto.name)} style={{ background: 'green', color: 'white' }}>Save</button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .modal-overlay {
          position: fixed;
          top:0; left:0;
          width:100vw;
          height:100vh;
          background: rgba(0,0,0,0.5);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .modal {
          background: white;
          padding: 24px;
          border-radius: 8px;
          max-width: 400px;
          width: 100%;
        }
        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          margin-top: 16px;
        }
      `}</style>
    </div>
  );
}
