import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function TodoList({ user }) {
  const [todos, setTodos] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteModalTodo, setDeleteModalTodo] = useState(null);
  const [editTodoData, setEditTodoData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [entriesPerPage, setEntriesPerPage] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: 'inserted_at', direction: 'desc' });
  const storageKey = `todos_${user.id}`;

  async function fetchTodos() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('todos')
        .select('*')
        .eq('user_id', user.id)
        .order('inserted_at', { ascending: false });
      if (error) throw error;
      setTodos(data || []);
      localStorage.setItem(storageKey, JSON.stringify(data || []));
    } catch {
      const cached = localStorage.getItem(storageKey);
      setTodos(cached ? JSON.parse(cached) : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTodos();
    const channel = supabase
      .channel(`public:todos:user=${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'todos', filter: `user_id=eq.${user.id}` },
        () => fetchTodos()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [user.id]);

  async function addTodo(e) {
    e?.preventDefault();
    if (!newTitle.trim()) return;
    const { data, error } = await supabase
      .from('todos')
      .insert({ user_id: user.id, title: newTitle.trim() })
      .select()
      .single();
    if (error) return alert(error.message);
    setTodos([data, ...todos]);
    localStorage.setItem(storageKey, JSON.stringify([data, ...todos]));
    setNewTitle('');
  }

  async function toggleTodo(todo) {
    const { data, error } = await supabase
      .from('todos')
      .update({ is_complete: !todo.is_complete })
      .eq('id', todo.id)
      .select()
      .single();
    if (error) return alert(error.message);
    const updated = todos.map(t => t.id === data.id ? data : t);
    setTodos(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
  }

  async function deleteTodoConfirmed(todo) {
    const { error } = await supabase.from('todos').delete().eq('id', todo.id);
    if (error) return alert(error.message);
    const updated = todos.filter(t => t.id !== todo.id);
    setTodos(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setDeleteModalTodo(null);
  }

  async function saveEdit(todoId, newTitleVal) {
    const { data, error } = await supabase
      .from('todos')
      .update({ title: newTitleVal })
      .eq('id', todoId)
      .select()
      .single();
    if (error) return alert(error.message);
    const updated = todos.map(t => t.id === data.id ? data : t);
    setTodos(updated);
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setEditTodoData(null);
  }

  const sortedTodos = [...todos].sort((a, b) => {
    if (!sortConfig.key) return 0;
    const aVal = a[sortConfig.key];
    const bVal = b[sortConfig.key];
    if (sortConfig.key === 'title') {
      return sortConfig.direction === 'asc'
        ? aVal.localeCompare(bVal)
        : bVal.localeCompare(aVal);
    }
    const dateA = new Date(aVal);
    const dateB = new Date(bVal);
    return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
  });

  const filteredTodos = sortedTodos.filter(todo => todo.title.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredTodos.length / entriesPerPage);
  const paginatedTodos = filteredTodos.slice((currentPage - 1) * entriesPerPage, currentPage * entriesPerPage);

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

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <h2>To-Do List</h2>

      <form onSubmit={addTodo} style={{ marginTop: 12 }}>
        <input placeholder="New todo" value={newTitle} onChange={e => setNewTitle(e.target.value)} />
        <button type="submit" style={{ marginLeft: 8 }}>Add</button>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
        <div>
          Show{' '}
          <select value={entriesPerPage} onChange={e => { setEntriesPerPage(Number(e.target.value)); setCurrentPage(1); }}>
            {[5, 10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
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
              <th>Complete</th>
              <th onClick={() => toggleSort('title')} style={{ cursor: 'pointer' }}>
                Title{getArrow('title')}
              </th>
              <th onClick={() => toggleSort('inserted_at')} style={{ cursor: 'pointer' }}>
                Created At{getArrow('inserted_at')}
              </th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedTodos.map(todo => (
              <tr key={todo.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ textAlign: 'center' }}>
                  <input type="checkbox" checked={todo.is_complete} onChange={() => toggleTodo(todo)} />
                </td>
                <td>
                  {editTodoData?.id === todo.id ? (
                    <>
                      <input value={editTodoData.title} onChange={e => setEditTodoData({ ...editTodoData, title: e.target.value })} />
                      <button onClick={() => saveEdit(todo.id, editTodoData.title)}>Save</button>
                      <button onClick={() => setEditTodoData(null)}>Cancel</button>
                    </>
                  ) : (
                    <span style={{ textDecoration: todo.is_complete ? 'line-through' : 'none' }}>
                      {todo.title}
                    </span>
                  )}
                </td>
                <td>{new Date(todo.inserted_at).toLocaleString()}</td>
                <td>
                  <button onClick={() => setEditTodoData({ id: todo.id, title: todo.title })}>Edit</button>
                  <button onClick={() => setDeleteModalTodo(todo)} style={{ marginLeft: 8, color: 'red' }}>Delete</button>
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

      {deleteModalTodo && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div style={{ background: 'white', padding: 24, borderRadius: 8, maxWidth: 400, width: '100%' }}>
            <p>Are you sure you want to delete "<strong>{deleteModalTodo.title}</strong>"?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button onClick={() => setDeleteModalTodo(null)}>Cancel</button>
              <button onClick={() => deleteTodoConfirmed(deleteModalTodo)} style={{ background: 'red', color: 'white' }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
