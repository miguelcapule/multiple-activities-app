import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import ReactMarkdown from 'react-markdown';

export default function MarkdownNotes({ user }) {
  const [notes, setNotes] = useState([]);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteModalNote, setDeleteModalNote] = useState(null);
  const [editNoteData, setEditNoteData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });
  const storageKey = `notes_${user.id}`;

  // Fetch notes
  async function fetchNotes() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('markdown_notes')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setNotes(data || []);
      localStorage.setItem(storageKey, JSON.stringify(data || []));
    } catch {
      const cached = localStorage.getItem(storageKey);
      setNotes(cached ? JSON.parse(cached) : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchNotes();
    const channel = supabase
      .channel(`public:markdown_notes:user=${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'markdown_notes', filter: `user_id=eq.${user.id}` },
        () => fetchNotes()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  // Add note
  async function addNote(e) {
    e?.preventDefault();
    if (!newNoteContent.trim()) return;
    const { data, error } = await supabase
      .from('markdown_notes')
      .insert({ user_id: user.id, content: newNoteContent.trim() })
      .select()
      .single();
    if (error) return alert(error.message);
    setNotes([data, ...notes]);
    localStorage.setItem(storageKey, JSON.stringify([data, ...notes]));
    setNewNoteContent('');
  }

  // Delete note
  async function deleteNoteConfirmed(note) {
    const { error } = await supabase.from('markdown_notes').delete().eq('id', note.id);
    if (error) return alert(error.message);
    const updated = notes.filter(n => n.id !== note.id);
    setNotes(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setDeleteModalNote(null);
  }

  // Edit note
  async function saveEdit(noteId, newContent) {
    const { data, error } = await supabase
      .from('markdown_notes')
      .update({ content: newContent })
      .eq('id', noteId)
      .select()
      .single();
    if (error) return alert(error.message);
    const updated = notes.map(n => (n.id === data.id ? data : n));
    setNotes(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setEditNoteData(null);
  }

  // Sorting
  const toggleSort = key => {
    setSortConfig(prev =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  };

  const getArrow = key => {
    if (sortConfig.key !== key) return '';
    return sortConfig.direction === 'asc' ? ' ▲' : ' ▼';
  };

  const sortedNotes = [...notes].sort((a, b) => {
    if (sortConfig.key === 'created_at') {
      const dateA = new Date(a.created_at);
      const dateB = new Date(b.created_at);
      return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
    }
    return 0;
  });

  const filteredNotes = sortedNotes.filter(n => n.content.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredNotes.length / entriesPerPage);
  const paginatedNotes = filteredNotes.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h2>Markdown Notes App</h2>

      <form onSubmit={addNote} style={{ marginTop: 12 }}>
        <textarea
          placeholder="Write a new note in Markdown..."
          value={newNoteContent}
          onChange={e => setNewNoteContent(e.target.value)}
          rows={4}
          style={{ width: '100%' }}
        />
        <button type="submit" style={{ marginTop: 8 }}>Add Note</button>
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
              <th onClick={() => toggleSort('created_at')} style={{ cursor: 'pointer' }}>Created At{getArrow('created_at')}</th>
              <th>Raw Markdown</th>
              <th>Preview</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedNotes.map(note => (
              <tr key={note.id} style={{ borderBottom: '1px solid #eee', verticalAlign: 'top' }}>
                <td>{new Date(note.created_at).toLocaleString()}</td>
                <td>
                  {editNoteData?.id === note.id ? (
                    <>
                      <textarea
                        value={editNoteData.content}
                        onChange={e => setEditNoteData({ ...editNoteData, content: e.target.value })}
                        rows={4}
                        style={{ width: '100%' }}
                      />
                      <button onClick={() => saveEdit(note.id, editNoteData.content)}>Save</button>
                      <button onClick={() => setEditNoteData(null)}>Cancel</button>
                    </>
                  ) : (
                    <pre style={{ whiteSpace: 'pre-wrap' }}>{note.content}</pre>
                  )}
                </td>
                <td><ReactMarkdown>{note.content}</ReactMarkdown></td>
                <td>
                  <button onClick={() => setEditNoteData({ id: note.id, content: note.content })}>Edit</button>
                  <button onClick={() => setDeleteModalNote(note)} style={{ marginLeft:8, color:'red' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div style={{ marginTop:12, display:'flex', justifyContent:'center', gap:8 }}>
        <button disabled={currentPage===1} onClick={()=>setCurrentPage(currentPage-1)}>Prev</button>
        <span>Page {currentPage} / {totalPages}</span>
        <button disabled={currentPage===totalPages || totalPages===0} onClick={()=>setCurrentPage(currentPage+1)}>Next</button>
      </div>

      {deleteModalNote && (
        <div style={{
          position:'fixed', top:0, left:0, width:'100vw', height:'100vh',
          background:'rgba(0,0,0,0.5)', display:'flex', alignItems:'center', justifyContent:'center'
        }}>
          <div style={{ background:'white', padding:24, borderRadius:8, maxWidth:400, width:'100%' }}>
            <p>Are you sure you want to delete this note?</p>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}>
              <button onClick={()=>setDeleteModalNote(null)}>Cancel</button>
              <button onClick={()=>deleteNoteConfirmed(deleteModalNote)} style={{ background:'red', color:'white' }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
