import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import Pagination from '../../components/Pagination';

const COST_CATEGORIES = [
  'Software / Tools',
  'Assets / Fonts',
  'Marketing / Ads',
  'Equipment',
  'Outsourcing',
  'Utilities / Internet',
  'Other',
];

const getTodayDate = () => new Date().toISOString().slice(0, 10);

const EMPTY_FORM = {
  id: null,
  title: '',
  category: 'Software / Tools',
  amount: '',
  cost_date: getTodayDate(),
  notes: '',
};

export default function AdminCosts() {
  const [costs, setCosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableError, setTableError] = useState('');

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMonth, setFilterMonth] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCosts = async () => {
    setLoading(true);
    setTableError('');
    const { data, error } = await supabase
      .from('costs')
      .select('*')
      .order('cost_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setTableError(
        `Could not load costs table (${error.message}). Make sure you ran the SQL migration.`
      );
    }
    setCosts(data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadCosts();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterCategory, filterMonth]);

  const openNewModal = () => {
    setForm({ ...EMPTY_FORM, cost_date: getTodayDate() });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (cost) => {
    setForm({
      id: cost.id,
      title: cost.title || '',
      category: cost.category || 'Software / Tools',
      amount: cost.amount ?? '',
      cost_date: cost.cost_date || getTodayDate(),
      notes: cost.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Title is required.');
      return;
    }

    setSaving(true);
    setFormError('');

    const payload = {
      title: form.title.trim(),
      category: form.category,
      amount: Number(form.amount) || 0,
      cost_date: form.cost_date || getTodayDate(),
      notes: form.notes.trim(),
      updated_at: new Date().toISOString(),
    };

    try {
      if (form.id) {
        const { error } = await supabase.from('costs').update(payload).eq('id', form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('costs').insert(payload);
        if (error) throw error;
      }
      setModalOpen(false);
      await loadCosts();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense record?')) return;
    await supabase.from('costs').delete().eq('id', id);
    await loadCosts();
  };

  const availableMonths = [...new Set(costs.map((c) => c.cost_date?.slice(0, 7)).filter(Boolean))];
  const currentMonthKey = new Date().toISOString().slice(0, 7);

  const filtered = costs.filter((c) => {
    const matchesCat = filterCategory === 'all' || c.category === filterCategory;
    const matchesMonth =
      filterMonth === 'all' || c.cost_date?.slice(0, 7) === filterMonth;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      c.title?.toLowerCase().includes(q) ||
      c.notes?.toLowerCase().includes(q) ||
      c.category?.toLowerCase().includes(q);
    return matchesCat && matchesMonth && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalAllTime = costs.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const totalThisMonth = costs
    .filter((c) => c.cost_date?.slice(0, 7) === currentMonthKey)
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const totalFiltered = filtered.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '20px',
        }}
      >
        <div
          className="card"
          style={{ borderTop: '4px solid var(--accent-color)', padding: '22px' }}
        >
          <div style={{ fontSize: '0.85rem', color: '#666' }}>ALL-TIME COSTS</div>
          <div style={{ fontFamily: 'Zuume', fontSize: '3rem', color: '#dc2626' }}>
            ₱{totalAllTime.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#666' }}>
            {costs.length} recorded expense(s)
          </div>
        </div>

        <div
          className="card"
          style={{ borderTop: '4px solid var(--secondary-accent-color)', padding: '22px' }}
        >
          <div style={{ fontSize: '0.85rem', color: '#666' }}>COSTS THIS MONTH</div>
          <div style={{ fontFamily: 'Zuume', fontSize: '3rem', color: 'var(--dark-text)' }}>
            ₱{totalThisMonth.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#666' }}>{currentMonthKey}</div>
        </div>

        <div
          className="card"
          style={{ borderTop: '4px solid #6b7280', padding: '22px' }}
        >
          <div style={{ fontSize: '0.85rem', color: '#666' }}>FILTERED TOTAL</div>
          <div style={{ fontFamily: 'Zuume', fontSize: '3rem', color: 'var(--accent-color)' }}>
            ₱{totalFiltered.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#666' }}>
            {filtered.length} matching item(s)
          </div>
        </div>
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <h2 style={{ fontSize: '2.2rem', margin: 0 }}>
            Costs & Expenses ({filtered.length})
          </h2>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              className="form-control"
              style={{ width: '190px' }}
              placeholder="Search cost..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="form-control"
              style={{ width: '175px' }}
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="all">All Categories</option>
              {COST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              className="form-control"
              style={{ width: '140px' }}
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
            >
              <option value="all">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button type="button" className="btn" onClick={openNewModal}>
              <i className="fa-solid fa-plus"></i> Add Cost
            </button>
          </div>
        </div>

        {tableError && <div className="alert alert-error">{tableError}</div>}

        {loading ? (
          <p>Loading costs...</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: '#666' }}>No expenses recorded yet.</p>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #eee' }}>
                    <th style={{ padding: '10px' }}>Date</th>
                    <th style={{ padding: '10px' }}>Expense</th>
                    <th style={{ padding: '10px' }}>Category</th>
                    <th style={{ padding: '10px' }}>Amount</th>
                    <th style={{ padding: '10px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                      <td style={{ padding: '10px', fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
                        {c.cost_date}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <strong>{c.title}</strong>
                        {c.notes && (
                          <div style={{ fontSize: '0.8rem', color: '#666' }}>{c.notes}</div>
                        )}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <span
                          style={{
                            background: '#f3f4f6',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                          }}
                        >
                          {c.category}
                        </span>
                      </td>
                      <td style={{ padding: '10px', fontWeight: 700, color: '#dc2626' }}>
                        -₱{Number(c.amount).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit"
                            onClick={() => openEditModal(c)}
                          >
                            <i className="fa-solid fa-pen"></i>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ color: '#dc2626' }}
                            title="Delete"
                            onClick={() => handleDelete(c.id)}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={safePage}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </div>

      {/* Locked Cost Modal */}
      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h2 style={{ fontSize: '2rem', margin: 0 }}>
                {form.id ? 'Edit Expense' : 'Add New Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#fff',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                }}
                aria-label="Close modal"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
              {formError && <div className="alert alert-error">{formError}</div>}

              <div className="form-group">
                <label>Expense Title *</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Adobe Creative Cloud, Canva Pro, Font License"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '14px',
                }}
              >
                <div className="form-group">
                  <label>Category *</label>
                  <select
                    className="form-control"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {COST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Amount (₱) *</label>
                  <input
                    type="number"
                    className="form-control"
                    min="0"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Date *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.cost_date}
                    onChange={(e) => setForm({ ...form, cost_date: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Notes (Optional)</label>
                <textarea
                  rows="3"
                  className="form-control"
                  placeholder="Receipt reference, subscription cycle, etc."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={saving}>
                  {saving ? 'Saving...' : form.id ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}