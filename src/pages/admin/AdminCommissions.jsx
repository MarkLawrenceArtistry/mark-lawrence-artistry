import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { getDeadlineMeta } from '../../lib/dateUtils';
import CommissionDetailModal from '../../components/CommissionDetailModal';
import CommissionReceiptModal from '../../components/CommissionReceiptModal';
import Pagination from '../../components/Pagination';

const EMPTY_FORM = {
  id: null,
  selected_client_key: '',
  crm_client_id: null,
  client_id: null,
  save_new_client: false,
  client_name: '',
  client_contact: '',
  client_email: '',
  fb_name: '',
  tag: '',
  description: '',
  total_amount: '',
  deadline: '',
  payment_status: 'paid',
  work_status: 'pending',
};

const PAYMENT_STATUS_STYLES = {
  unpaid: { background: '#fef3c7', color: '#92400e', borderColor: '#f59e0b' },
  paid: { background: '#dcfce7', color: '#166534', borderColor: '#22c55e' },
  refunded: { background: '#fee2e2', color: '#991b1b', borderColor: '#ef4444' },
};

const WORK_STATUS_STYLES = {
  pending: { background: '#f3f4f6', color: '#374151', borderColor: '#9ca3af' },
  in_progress: { background: '#dbeafe', color: '#1e40af', borderColor: '#3b82f6' },
  revision: { background: '#ede9fe', color: '#5b21b6', borderColor: '#8b5cf6' },
  completed: { background: '#dcfce7', color: '#166534', borderColor: '#22c55e' },
  cancelled: { background: '#fee2e2', color: '#991b1b', borderColor: '#ef4444' },
};

function toLocalDateStr(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function AdminCommissions() {
  const [commissions, setCommissions] = useState([]);
  const [products, setProducts] = useState([]);
  const [clients, setClients] = useState([]);
  const [profiles, setProfiles] = useState([]);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [detailOrder, setDetailOrder] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState('');
  const [filterPayment, setFilterPayment] = useState('all');
  const [filterDeadline, setFilterDeadline] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadData = async () => {
    const [
      { data: commData },
      { data: prodData },
      { data: clientData },
      { data: profileData },
    ] = await Promise.all([
      supabase.from('commissions').select('*').order('created_at', { ascending: false }),
      supabase.from('products').select('title, price').order('sort_order'),
      supabase.from('clients').select('*').order('full_name', { ascending: true }),
      supabase.from('profiles').select('*').order('full_name', { ascending: true }),
    ]);
    setCommissions(commData || []);
    setProducts(prodData || []);
    setClients(clientData || []);
    setProfiles(profileData || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterPayment, filterDeadline, startDate, endDate]);

  const openNewModal = () => {
    setForm(EMPTY_FORM);
    setMsg({ type: '', text: '' });
    setFormModalOpen(true);
  };

  const openEditModal = (c) => {
    let selectedKey = '';
    if (c.crm_client_id) {
      selectedKey = `client:${c.crm_client_id}`;
    } else if (c.client_id) {
      selectedKey = `profile:${c.client_id}`;
    }

    setForm({
      id: c.id,
      selected_client_key: selectedKey,
      crm_client_id: c.crm_client_id || null,
      client_id: c.client_id || null,
      save_new_client: false,
      client_name: c.client_name || '',
      client_contact: c.client_contact || '',
      client_email: c.client_email || '',
      fb_name: c.fb_name || '',
      tag: c.tag || '',
      description: c.description || '',
      total_amount: c.total_amount || 0,
      deadline: c.deadline || '',
      payment_status: c.payment_status,
      work_status: c.work_status,
    });
    setMsg({ type: '', text: '' });
    setFormModalOpen(true);
  };

  const handleClientSelect = (key) => {
    if (!key) {
      setForm((prev) => ({
        ...prev,
        selected_client_key: '',
        crm_client_id: null,
        client_id: null,
      }));
      return;
    }

    if (key.startsWith('client:')) {
      const id = key.replace('client:', '');
      const found = clients.find((c) => c.id === id);
      if (found) {
        setForm((prev) => ({
          ...prev,
          selected_client_key: key,
          crm_client_id: found.id,
          client_id: found.profile_id || null,
          save_new_client: false,
          client_name: found.full_name || '',
          client_contact: found.contact_number || '',
          client_email: found.email || '',
          fb_name: found.fb_name || '',
        }));
      }
      return;
    }

    if (key.startsWith('profile:')) {
      const id = key.replace('profile:', '');
      const found = profiles.find((p) => p.id === id);
      if (found) {
        setForm((prev) => ({
          ...prev,
          selected_client_key: key,
          crm_client_id: null,
          client_id: found.id,
          save_new_client: false,
          client_name: found.full_name || found.email || '',
          client_contact: found.contact_number || '',
          client_email: found.email || '',
          fb_name: found.fb_name || '',
        }));
      }
    }
  };

  const handleProductPreset = (title) => {
    const found = products.find((p) => p.title === title);
    if (found) {
      setForm((prev) => ({
        ...prev,
        tag: found.title,
        total_amount: prev.total_amount || found.price,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg({ type: '', text: '' });

    try {
      let crmClientId = form.crm_client_id;

      if (!crmClientId && !form.client_id && form.save_new_client && form.client_name.trim()) {
        const { data: newClient, error: clientErr } = await supabase
          .from('clients')
          .insert({
            full_name: form.client_name.trim(),
            contact_number: form.client_contact.trim(),
            email: form.client_email.trim(),
            fb_name: form.fb_name.trim(),
          })
          .select()
          .single();

        if (clientErr) throw clientErr;
        crmClientId = newClient.id;
      }

      const payload = {
        crm_client_id: crmClientId || null,
        client_id: form.client_id || null,
        client_name: form.client_name.trim(),
        client_contact: form.client_contact.trim(),
        client_email: form.client_email.trim(),
        fb_name: form.fb_name.trim(),
        tag: form.tag.trim() || 'Custom',
        description: form.description.trim(),
        total_amount: Number(form.total_amount) || 0,
        deadline: form.deadline || null,
        payment_status: form.payment_status,
        work_status: form.work_status,
        updated_at: new Date().toISOString(),
      };

      if (form.id) {
        const { error } = await supabase
          .from('commissions')
          .update(payload)
          .eq('id', form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('commissions').insert({
          ...payload,
          source: 'manual_admin',
          payment_method: 'GCash via Facebook',
        });
        if (error) throw error;
      }
      setFormModalOpen(false);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const quickUpdateStatus = async (id, field, value) => {
    await supabase
      .from('commissions')
      .update({ [field]: value, updated_at: new Date().toISOString() })
      .eq('id', id);
    setCommissions((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this commission record?')) return;
    await supabase.from('commissions').delete().eq('id', id);
    await loadData();
  };

  const filtered = commissions.filter((c) => {
    const matchesPayment = filterPayment === 'all' || c.payment_status === filterPayment;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      c.client_name?.toLowerCase().includes(q) ||
      c.tag?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q);

    const rowDate = toLocalDateStr(c.created_at);
    const matchesStart = !startDate || (rowDate && rowDate >= startDate);
    const matchesEnd = !endDate || (rowDate && rowDate <= endDate);

    let matchesDeadline = true;
    if (filterDeadline !== 'all') {
      const dl = getDeadlineMeta(c.deadline, c.work_status);
      if (filterDeadline === 'none') matchesDeadline = !c.deadline;
      else if (filterDeadline === 'overdue') matchesDeadline = !!dl && !dl.isDone && dl.urgency === 'overdue';
      else if (filterDeadline === 'today') matchesDeadline = !!dl && !dl.isDone && dl.urgency === 'today';
      else if (filterDeadline === 'soon')
        matchesDeadline = !!dl && !dl.isDone && (dl.urgency === 'today' || dl.urgency === 'soon');
      else if (filterDeadline === 'upcoming') matchesDeadline = !!dl && !dl.isDone && dl.diffDays >= 0;
    }

    return matchesPayment && matchesSearch && matchesStart && matchesEnd && matchesDeadline;
  });

  const activeFilterCount =
    (search ? 1 : 0) +
    (filterPayment !== 'all' ? 1 : 0) +
    (filterDeadline !== 'all' ? 1 : 0) +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const linkedProfileIds = new Set(clients.map((c) => c.profile_id).filter(Boolean));
  const unlinkedProfiles = profiles.filter((p) => !linkedProfileIds.has(p.id));

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <h2 style={{ fontSize: '2.2rem', margin: 0 }}>
          Commissions ({filtered.length})
        </h2>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn secondary"
            style={
              showFilters || activeFilterCount > 0
                ? { backgroundColor: 'var(--accent-color)' }
                : undefined
            }
            onClick={() => setShowFilters((prev) => !prev)}
          >
            <i className="fa-solid fa-filter"></i>{' '}
            {showFilters ? 'Hide Filters' : 'Filters'}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>

          <button type="button" className="btn" onClick={openNewModal}>
            <i className="fa-solid fa-plus"></i> Input New Commission
          </button>
        </div>
      </div>

      {showFilters && (
        <div
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            marginBottom: '18px',
            background: '#f8f9fa',
            padding: '12px',
            borderRadius: '10px',
            border: '1px solid #e5e7eb',
          }}
        >
          <div style={{ flex: '1 1 200px' }}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
              Search
            </label>
            <input
              type="text"
              className="form-control"
              placeholder="Search client or tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: '0 1 150px' }}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
              Payment Status
            </label>
            <select
              className="form-control"
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
            >
              <option value="all">All Payments</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          <div style={{ flex: '0 1 165px' }}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
              Deadline
            </label>
            <select
              className="form-control"
              value={filterDeadline}
              onChange={(e) => setFilterDeadline(e.target.value)}
            >
              <option value="all">All Deadlines</option>
              <option value="overdue">Overdue</option>
              <option value="today">Due Today</option>
              <option value="soon">Due in 3 Days</option>
              <option value="upcoming">Upcoming Active</option>
              <option value="none">No Deadline</option>
            </select>
          </div>

          <div style={{ flex: '0 1 155px' }}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
              Start Date
            </label>
            <input
              type="date"
              className="form-control"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div style={{ flex: '0 1 155px' }}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
              End Date
            </label>
            <input
              type="date"
              className="form-control"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn-small"
              style={{ background: '#6b7280', height: '42px', borderRadius: '8px' }}
              onClick={() => {
                setSearch('');
                setFilterPayment('all');
                setFilterDeadline('all');
                setStartDate('');
                setEndDate('');
              }}
            >
              <i className="fa-solid fa-xmark"></i> Clear
            </button>
          )}
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #eee' }}>
              <th style={{ padding: '10px' }}>Date</th>
              <th style={{ padding: '10px' }}>Client</th>
              <th style={{ padding: '10px' }}>Tag</th>
              <th style={{ padding: '10px' }}>Deadline</th>
              <th style={{ padding: '10px' }}>Sale</th>
              <th style={{ padding: '10px' }}>Payment</th>
              <th style={{ padding: '10px' }}>Work</th>
              <th style={{ padding: '10px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ padding: '24px', textAlign: 'center', color: '#666' }}>
                  No commissions match your current filters.
                </td>
              </tr>
            ) : (
              paginated.map((c) => {
                const payStyle =
                  PAYMENT_STATUS_STYLES[c.payment_status] || PAYMENT_STATUS_STYLES.unpaid;
                const workStyle =
                  WORK_STATUS_STYLES[c.work_status] || WORK_STATUS_STYLES.pending;
                const dl = getDeadlineMeta(c.deadline, c.work_status);

                return (
                  <tr
                    key={c.id}
                    style={{
                      borderBottom: '1px solid #f0f0f0',
                      borderLeft: `4px solid ${payStyle.borderColor}`,
                    }}
                  >
                    <td style={{ padding: '10px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                      {new Date(c.created_at).toLocaleDateString()}
                      <div style={{ fontSize: '0.75rem', color: '#888' }}>
                        {c.source === 'website_cart' ? 'Cart Order' : 'Manual'}
                      </div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <strong>{c.client_name}</strong>
                      <div style={{ fontSize: '0.8rem', color: '#666' }}>
                        {c.fb_name || c.client_contact || c.client_email}
                      </div>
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
                        {c.tag}
                      </span>
                    </td>
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                      {dl ? (
                        <div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                            {dl.formatted}
                          </div>
                          {!dl.isDone && (
                            <span
                              className="status-pill"
                              style={{ ...dl.badgeStyle, marginTop: '3px', fontSize: '0.7rem' }}
                            >
                              {dl.label}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: '#9ca3af' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '10px', fontWeight: 600 }}>
                      ₱{Number(c.total_amount).toLocaleString()}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <select
                        className="status-select"
                        style={{
                          backgroundColor: payStyle.background,
                          color: payStyle.color,
                          borderColor: payStyle.borderColor,
                          minWidth: '112px',
                        }}
                        value={c.payment_status}
                        onChange={(e) => quickUpdateStatus(c.id, 'payment_status', e.target.value)}
                      >
                        <option value="unpaid">Unpaid</option>
                        <option value="paid">Paid</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <select
                        className="status-select"
                        style={{
                          backgroundColor: workStyle.background,
                          color: workStyle.color,
                          borderColor: workStyle.borderColor,
                          minWidth: '126px',
                        }}
                        value={c.work_status}
                        onChange={(e) => quickUpdateStatus(c.id, 'work_status', e.target.value)}
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="revision">Revision</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title="View Details"
                          onClick={() => setDetailOrder(c)}
                        >
                          <i className="fa-solid fa-eye"></i>
                        </button>
                        <button
                          type="button"
                          className="icon-btn accent"
                          title="Receipt"
                          onClick={() => setReceiptOrder(c)}
                        >
                          <i className="fa-solid fa-receipt"></i>
                        </button>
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
                );
              })
            )}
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

      {formModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box wide">
            <div className="modal-header">
              <h2 style={{ fontSize: '2rem', margin: 0 }}>
                {form.id ? 'Edit Commission' : 'Input New Commission'}
              </h2>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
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
              {msg.text && <div className={`alert alert-${msg.type}`}>{msg.text}</div>}

              <div
                style={{
                  background: '#f8f9fa',
                  border: '1px solid #e5e7eb',
                  padding: '14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                }}
              >
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Select Client from Directory (Optional)</label>
                  <select
                    className="form-control"
                    value={form.selected_client_key}
                    onChange={(e) => handleClientSelect(e.target.value)}
                  >
                    <option value="">-- Manual / Custom Client Entry --</option>
                    {clients.length > 0 && (
                      <optgroup label="Saved Clients (CRM)">
                        {clients.map((cl) => (
                          <option key={cl.id} value={`client:${cl.id}`}>
                            {cl.full_name}
                            {cl.fb_name ? ` — ${cl.fb_name}` : ''}
                            {cl.contact_number ? ` (${cl.contact_number})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {unlinkedProfiles.length > 0 && (
                      <optgroup label="Registered Website Accounts">
                        {unlinkedProfiles.map((pr) => (
                          <option key={pr.id} value={`profile:${pr.id}`}>
                            {pr.full_name || pr.email} ({pr.email})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '14px',
                }}
              >
                <div className="form-group">
                  <label>Client Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.client_name}
                    onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Quick Preset (Optional)</label>
                  <select
                    className="form-control"
                    defaultValue=""
                    onChange={(e) => handleProductPreset(e.target.value)}
                  >
                    <option value="">-- Select service preset --</option>
                    {products.map((p) => (
                      <option key={p.title} value={p.title}>
                        {p.title} (₱{p.price})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Tag / Service Type *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.tag}
                    onChange={(e) => setForm({ ...form, tag: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Sale Amount (₱) *</label>
                  <input
                    type="number"
                    className="form-control"
                    min="0"
                    value={form.total_amount}
                    onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Deadline</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.deadline}
                    onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Contact Number</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.client_contact}
                    onChange={(e) => setForm({ ...form, client_contact: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    value={form.client_email}
                    onChange={(e) => setForm({ ...form, client_email: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Facebook Name / Link</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.fb_name}
                    onChange={(e) => setForm({ ...form, fb_name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Payment Status</label>
                  <select
                    className="form-control"
                    value={form.payment_status}
                    onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="paid">Paid</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Work Status</label>
                  <select
                    className="form-control"
                    value={form.work_status}
                    onChange={(e) => setForm({ ...form, work_status: e.target.value })}
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="revision">Revision</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              {!form.crm_client_id && !form.client_id && (
                <div
                  className="form-group"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <input
                    id="saveNewClientCheck"
                    type="checkbox"
                    checked={form.save_new_client}
                    onChange={(e) =>
                      setForm({ ...form, save_new_client: e.target.checked })
                    }
                  />
                  <label htmlFor="saveNewClientCheck" style={{ margin: 0 }}>
                    Save this client to my Client Directory for future commissions
                  </label>
                </div>
              )}

              <div className="form-group">
                <label>Commission Description / Brief</label>
                <textarea
                  rows="4"
                  className="form-control"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setFormModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={saving}>
                  {saving ? 'Saving...' : form.id ? 'Update Commission' : 'Save Commission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CommissionDetailModal
        commission={detailOrder}
        onClose={() => setDetailOrder(null)}
        onOpenReceipt={(order) => setReceiptOrder(order)}
      />
      <CommissionReceiptModal
        commission={receiptOrder}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}