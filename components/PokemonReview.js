import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function PokemonReview({ user }) {
  const [pokemonList, setPokemonList] = useState([]);
  const [reviews, setReviews] = useState({});
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteModal, setDeleteModal] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [reviewInput, setReviewInput] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });
  const BUCKET_NAME = 'pokemon-images';

  // Fetch Pokemon
  async function fetchPokemon() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('pokemon')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setPokemonList(data || []);
      data?.forEach(p => fetchReviews(p.id));
    } catch {
      setPokemonList([]);
    } finally {
      setLoading(false);
    }
  }

  // Fetch reviews
  async function fetchReviews(pokemonId) {
    const { data, error } = await supabase
      .from('pokemon_reviews')
      .select('*')
      .eq('pokemon_id', pokemonId)
      .order('created_at', { ascending: false });
    if (!error) setReviews(prev => ({ ...prev, [pokemonId]: data }));
  }

  useEffect(() => {
    fetchPokemon();
    const channel = supabase
      .channel(`public:pokemon:user=${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pokemon', filter: `user_id=eq.${user.id}` }, () => fetchPokemon())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  // Upload Pokemon
  async function uploadPokemon(e) {
    e.preventDefault();
    if (!file) return alert('Select a file');
    const fileName = `${Date.now()}_${file.name}`;
    const filePath = `uploads/${user.id}/${fileName}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET_NAME).upload(filePath, file);
    if (uploadError) return alert('Upload failed: ' + uploadError.message);

    const { data, error } = await supabase
      .from('pokemon')
      .insert({ user_id: user.id, name: file.name, path: filePath })
      .select()
      .single();
    if (error) return alert(error.message);

    setPokemonList([data, ...pokemonList]);
    setFile(null);
    e.target.reset();
  }

  // Delete Pokemon
  async function deletePokemonConfirmed(p) {
    await supabase.storage.from(BUCKET_NAME).remove([p.path]);
    const { error } = await supabase.from('pokemon').delete().eq('id', p.id);
    if (error) return alert(error.message);
    setPokemonList(pokemonList.filter(x => x.id !== p.id));
    setDeleteModal(null);
  }

  // Edit Pokemon name
  async function saveEdit(pokemonId, newName) {
    const { data, error } = await supabase
      .from('pokemon')
      .update({ name: newName })
      .eq('id', pokemonId)
      .select()
      .single();
    if (error) return alert(error.message);
    setPokemonList(pokemonList.map(x => (x.id === data.id ? data : x)));
    setEditModal(null);
  }

  // Add review
  async function addReview(pokemonId) {
    const text = reviewInput[pokemonId];
    if (!text) return alert('Enter review text');
    const { data, error } = await supabase
      .from('pokemon_reviews')
      .insert({ pokemon_id: pokemonId, user_id: user.id, review_text: text })
      .select()
      .single();
    if (error) return alert(error.message);
    fetchReviews(pokemonId);
    setReviewInput(prev => ({ ...prev, [pokemonId]: '' }));
  }

  // Sorting
  const toggleSort = key =>
    setSortConfig(prev => prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' });
  const getArrow = key => (sortConfig.key !== key ? '' : sortConfig.direction === 'asc' ? ' ▲' : ' ▼');

  const sortedPokemon = [...pokemonList].sort((a, b) => {
    const { key, direction } = sortConfig;
    if (key === 'name') return direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
    if (key === 'created_at') return direction === 'asc' ? new Date(a.created_at) - new Date(b.created_at) : new Date(b.created_at) - new Date(a.created_at);
    return 0;
  });

  const filteredPokemon = sortedPokemon.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredPokemon.length / entriesPerPage);
  const paginatedPokemon = filteredPokemon.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);
  const getPublicUrl = path => supabase.storage.from(BUCKET_NAME).getPublicUrl(path).data.publicUrl;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h2>Pokemon Review App</h2>
      <form onSubmit={uploadPokemon} style={{ marginTop: 12 }}>
        <input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} />
        <button type="submit" style={{ marginLeft: 8 }}>Upload Pokemon</button>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
        <div>
          Show{' '}
          <select value={entriesPerPage} onChange={e => { setEntriesPerPage(Number(e.target.value)); setCurrentPage(1); }}>
            {[5,10,20,50].map(n => <option key={n} value={n}>{n}</option>)}
          </select> entries
        </div>
        <div>
          Search: <input value={searchTerm} onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }} />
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
            {paginatedPokemon.map(p => (
              <tr key={p.id} style={{ borderBottom: '1px solid #eee' }}>
                <td><img src={getPublicUrl(p.path)} alt={p.name} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 4 }} /></td>
                <td>{p.name}</td>
                <td>{new Date(p.created_at).toLocaleString()}</td>
                <td>
                  <ul>{(reviews[p.id] || []).map(r => <li key={r.id}>{r.review_text}</li>)}</ul>
                  <input type="text" value={reviewInput[p.id] || ''} onChange={e => setReviewInput(prev => ({ ...prev, [p.id]: e.target.value }))} placeholder="Add review" />
                  <button onClick={() => addReview(p.id)}>Add</button>
                </td>
                <td>
                  <button onClick={() => setEditModal(p)}>Rename</button>
                  <button onClick={() => setDeleteModal(p)} style={{ marginLeft:8,color:'red' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Pagination */}
      <div style={{ marginTop:12, display:'flex', justifyContent:'center', gap:8 }}>
        <button disabled={currentPage===1} onClick={()=>setCurrentPage(currentPage-1)}>Prev</button>
        <span>Page {currentPage} / {totalPages}</span>
        <button disabled={currentPage===totalPages || totalPages===0} onClick={()=>setCurrentPage(currentPage+1)}>Next</button>
      </div>

      {/* Delete Modal */}
      {deleteModal && (
        <div className="modal-overlay">
          <div className="modal">
            <p>Delete "<strong>{deleteModal.name}</strong>"?</p>
            <div className="modal-actions">
              <button onClick={()=>setDeleteModal(null)}>Cancel</button>
              <button onClick={()=>deletePokemonConfirmed(deleteModal)} style={{background:'red',color:'white'}}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editModal && (
        <div className="modal-overlay">
          <div className="modal">
            <p>Rename "<strong>{editModal.name}</strong>"</p>
            <input type="text" value={editModal.name} onChange={e=>setEditModal({...editModal,name:e.target.value})} />
            <div className="modal-actions">
              <button onClick={()=>setEditModal(null)}>Cancel</button>
              <button onClick={()=>saveEdit(editModal.id,editModal.name)} style={{background:'green',color:'white'}}>Save</button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .modal-overlay{position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;}
        .modal{background:white;padding:24px;border-radius:8px;max-width:400px;width:100%;}
        .modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;}
      `}</style>
    </div>
  );
}
