import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function DriveLite({ user }) {
  const [photos, setPhotos] = useState([]);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteModalPhoto, setDeleteModalPhoto] = useState(null);
  const [editPhotoData, setEditPhotoData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });
  const storageKey = `photos_${user.id}`;
  const BUCKET_NAME = 'google-drive-lite'; // Must match your Supabase bucket

  // Fetch photos
  async function fetchPhotos() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('photos')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setPhotos(data || []);
      localStorage.setItem(storageKey, JSON.stringify(data || []));
    } catch {
      const cached = localStorage.getItem(storageKey);
      setPhotos(cached ? JSON.parse(cached) : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPhotos();
    const channel = supabase
      .channel(`public:photos:user=${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'photos', filter: `user_id=eq.${user.id}` },
        () => fetchPhotos()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  // Upload file
  async function uploadPhoto(e) {
    e.preventDefault();
    if (!file) return alert('Select a file first');

    const fileName = `${Date.now()}_${file.name}`;
    const filePath = `uploads/${user.id}/${fileName}`; 

    // Upload file
    const { error: uploadError } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, file);

    if (uploadError) return alert('Upload failed: ' + uploadError.message);

    // Insert DB record
    const { data, error } = await supabase
        .from('photos')
        .insert({
        user_id: user.id,
        name: file.name,
        path: filePath,
        })
        .select()
        .single();

    if (error) return alert('DB insert failed: ' + error.message);

    setPhotos([data, ...photos]);
    localStorage.setItem(storageKey, JSON.stringify([data, ...photos]));
    setFile(null);
    e.target.reset();
    alert('File uploaded successfully!');
  }

  // Delete photo
  async function deletePhotoConfirmed(photo) {
    await supabase.storage.from(BUCKET_NAME).remove([photo.path]);
    const { error } = await supabase.from('photos').delete().eq('id', photo.id);
    if (error) return alert(error.message);
    const updated = photos.filter(p => p.id !== photo.id);
    setPhotos(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setDeleteModalPhoto(null);
  }

  // Rename photo
  async function saveEdit(photoId, newName) {
    const { data, error } = await supabase
      .from('photos')
      .update({ name: newName })
      .eq('id', photoId)
      .select()
      .single();
    if (error) return alert(error.message);
    const updated = photos.map(p => (p.id === data.id ? data : p));
    setPhotos(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setEditPhotoData(null);
  }

  // Sorting
  const toggleSort = key => {
    setSortConfig(prev =>
      prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }
    );
  };
  const getArrow = key => (sortConfig.key !== key ? '' : sortConfig.direction === 'asc' ? ' ▲' : ' ▼');

  const sortedPhotos = [...photos].sort((a, b) => {
    const { key, direction } = sortConfig;

    let aVal = a[key];
    let bVal = b[key];

    // Handle name as string
    if (key === 'name') {
        return direction === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }

    // Handle date
    if (key === 'created_at') {
        const dateA = new Date(aVal);
        const dateB = new Date(bVal);
        return direction === 'asc' ? dateA - dateB : dateB - dateA;
    }

    return 0;
  });

  const filteredPhotos = sortedPhotos.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredPhotos.length / entriesPerPage);
  const paginatedPhotos = filteredPhotos.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);

  const getPublicUrl = path => supabase.storage.from(BUCKET_NAME).getPublicUrl(path).data.publicUrl;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h2>Google Drive Lite</h2>

      <form onSubmit={uploadPhoto} style={{ marginTop: 12 }}>
        <input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} />
        <button type="submit" style={{ marginLeft: 8 }}>Upload</button>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
        <div>
          Show{' '}
          <select value={entriesPerPage} onChange={e => { setEntriesPerPage(Number(e.target.value)); setCurrentPage(1); }}>
            {[5, 10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
          </select>{' '}
          entries
        </div>
        <div>
          Search:{' '}
          <input value={searchTerm} onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }} />
        </div>
      </div>

      {loading ? <p>Loading...</p> : (
        <table style={{ width: '100%', marginTop: 8, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #ccc' }}>
              <th>Preview</th>
              <th onClick={() => toggleSort('name')} style={{ cursor: 'pointer' }}>Name{getArrow('name')}</th>
              <th onClick={() => toggleSort('created_at')} style={{ cursor: 'pointer' }}>Uploaded{getArrow('created_at')}</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedPhotos.map(photo => (
              <tr key={photo.id} style={{ borderBottom: '1px solid #eee' }}>
                <td>
                  <img src={getPublicUrl(photo.path)} alt={photo.name} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 4 }} />
                </td>
                <td>
                  {editPhotoData?.id === photo.id ? (
                    <>
                      <input value={editPhotoData.name} onChange={e => setEditPhotoData({ ...editPhotoData, name: e.target.value })} />
                      <button onClick={() => saveEdit(photo.id, editPhotoData.name)}>Save</button>
                      <button onClick={() => setEditPhotoData(null)}>Cancel</button>
                    </>
                  ) : photo.name}
                </td>
                <td>{new Date(photo.created_at).toLocaleString()}</td>
                <td>
                  <button onClick={() => setEditPhotoData({ id: photo.id, name: photo.name })}>Rename</button>
                  <button onClick={() => setDeleteModalPhoto(photo)} style={{ marginLeft: 8, color: 'red' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center', gap: 8 }}>
        <button disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>Prev</button>
        <span>Page {currentPage} / {totalPages}</span>
        <button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage(currentPage + 1)}>Next</button>
      </div>

      {deleteModalPhoto && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
                      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: 'white', padding: 24, borderRadius: 8, maxWidth: 400, width: '100%' }}>
            <p>Are you sure you want to delete "<strong>{deleteModalPhoto.name}</strong>"?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button onClick={() => setDeleteModalPhoto(null)}>Cancel</button>
              <button onClick={() => deletePhotoConfirmed(deleteModalPhoto)} style={{ background: 'red', color: 'white' }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
