import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import Pagination from '../../components/Pagination';

const EMPTY_CLIENT_FORM = {
  id: null,
  full_name: '',
  contact_number: '',
  email: '',
  fb_name: '',
  notes: '',
  profile_id: '',
};

export default function AdminUsers() {
  const [activeTab, setActiveTab] = useState('clients');
  const [clients, setClients] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tableError, setTableError] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_CLIENT_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setTableError('');

    const [
      { data: clientsData, error: clientsErr },
      { data: profilesData },
      { data: commData },
    ] = await Promise.all([
      supabase.from('clients').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase
        .from('commissions')
        .select('client_id, crm_client_id, total_amount, payment_status'),
    ]);

    if (clientsErr) {
      setTableError(
        `Could not load clients table (${clientsErr.message}). Make sure you ran the SQL migration.`
      );
    }

    setClients(clientsData || []);
    setProfiles(profilesData || []);
    setCommissions(commData || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeTab]);

  const getClientStats = (client) => {
    let ordersCount = 0;
    let paidTotal = 0;
    commissions.forEach((c) => {
      const matchesCrm = c.crm_client_id && c.crm_client_id === client.id;
      const matchesProfile = client.profile_id && c.client_id === client.profile_id;
      if (matchesCrm || matchesProfile) {
        ordersCount += 1;
        if (c.payment_status === 'paid') {
          paidTotal += Number(c.total_amount) || 0;
        }
      }
    });
    return { ordersCount, paidTotal };
  };

  const getProfileStats = (profileId) => {
    let ordersCount = 0;
    let paidTotal = 0;
    commissions.forEach((c) => {
      if (c.client_id === profileId) {
        ordersCount += 1;
        if (c.payment_status === 'paid') {
          paidTotal += Number(c.total_amount) || 0;
        }
      }
    });
    return { ordersCount, paidTotal };
  };

  const openNewModal = () => {
    setForm(EMPTY_CLIENT_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (client) => {
    setForm({
      id: client.id,
      full_name: client.full_name || '',
      contact_number: client.contact_number || '',
      email: client.email || '',
      fb_name: client.fb_name || '',
      notes: client.notes || '',
      profile_id: client.profile_id || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setFormError('Client name is required.');
      return;
    }

    setSaving(true);
    setFormError('');

    const payload = {
      full_name: form.full_name.trim(),
      contact_number: form.contact_number.trim(),
      email: form.email.trim(),
      fb_name: form.fb_name.trim(),
      notes: form.notes.trim(),
      profile_id: form.profile_id || null,
      updated_at: new Date().toISOString(),
    };

    try {
      if (form.id) {
        const { error } = await supabase
          .from('clients')
          .update(payload)
          .eq('id', form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('clients').insert(payload);
        if (error) throw error;
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClient = async (client) => {
    if (
      !window.confirm(
        `Delete client "${client.full_name}"? Existing commissions will keep their saved text details.`
      )
    ) {
      return;
    }
    await supabase.from('clients').delete().eq('id', client.id);
    await loadData();
  };

  const handleImportProfile = async (profile) => {
    const { error } = await supabase.from('clients').insert({
      profile_id: profile.id,
      full_name: profile.full_name || profile.email || 'Client',
      email: profile.email || '',
      contact_number: profile.contact_number || '',
      fb_name: profile.fb_name || '',
      notes: 'Imported from website account',
    });
    if (!error) {
      await loadData();
      setActiveTab('clients');
    }
  };

  const q = search.toLowerCase();

  const filteredClients = clients.filter(
    (c) =>
      !q ||
      c.full_name?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.contact_number?.toLowerCase().includes(q) ||
      c.fb_name?.toLowerCase().includes(q)
  );

  const filteredProfiles = profiles.filter(
    (u) =>
      !q ||
      u.full_name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.contact_number?.toLowerCase().includes(q) ||
      u.fb_name?.toLowerCase().includes(q)
  );

  const activeList = activeTab === 'clients' ? filteredClients : filteredProfiles;
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClients = filteredClients.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );
  const paginatedProfiles = filteredProfiles.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const linkedProfileIds = new Set(clients.map((c) => c.profile_id).filter(Boolean));

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '2.2rem', margin: 0 }}>Clients & Users</h2>
          <p style={{ color: '#666', fontSize: '0.88rem', margin: 0 }}>
            Manage your client directory for quick selection when logging commissions.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            className="form-control"
            style={{ width: '240px' }}
            placeholder="Search name, email, contact, FB..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn" onClick={openNewModal}>
            <i className="fa-solid fa-user-plus"></i> Add Client
          </button>
        </div>
      </div>

      {tableError && <div className="alert alert-error">{tableError}</div>}

      <div className="admin-tabs">
        <button
          type="button"
          className={`admin-tab-btn ${activeTab === 'clients' ? 'active' : ''}`}
          onClick={() => setActiveTab('clients')}
        >
          <i className="fa-solid fa-address-book"></i> Client Directory ({filteredClients.length})
        </button>
        <button
          type="button"
          className={`admin-tab-btn ${activeTab === 'accounts' ? 'active' : ''}`}
          onClick={() => setActiveTab('accounts')}
        >
          <i className="fa-solid fa-users"></i> Registered Accounts ({filteredProfiles.length})
        </button>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : activeTab === 'clients' ? (
        filteredClients.length === 0 ? (
          <p style={{ color: '#666' }}>
            No clients yet. Click <strong>Add Client</strong> to create one.
          </p>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #eee' }}>
                    <th style={{ padding: '10px' }}>Client Name</th>
                    <th style={{ padding: '10px' }}>Contact #</th>
                    <th style={{ padding: '10px' }}>Facebook</th>
                    <th style={{ padding: '10px' }}>Email</th>
                    <th style={{ padding: '10px' }}>Orders</th>
                    <th style={{ padding: '10px' }}>Paid Spent</th>
                    <th style={{ padding: '10px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedClients.map((c) => {
                    const st = getClientStats(c);
                    return (
                      <tr key={c.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                        <td style={{ padding: '10px' }}>
                          <strong>{c.full_name}</strong>
                          {c.notes && (
                            <div style={{ fontSize: '0.78rem', color: '#666' }}>{c.notes}</div>
                          )}
                        </td>
                        <td style={{ padding: '10px' }}>{c.contact_number || '—'}</td>
                        <td style={{ padding: '10px' }}>{c.fb_name || '—'}</td>
                        <td style={{ padding: '10px' }}>{c.email || '—'}</td>
                        <td style={{ padding: '10px' }}>{st.ordersCount}</td>
                        <td style={{ padding: '10px', fontWeight: 600 }}>
                          ₱{st.paidTotal.toLocaleString()}
                        </td>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Edit Client"
                              onClick={() => openEditModal(c)}
                            >
                              <i className="fa-solid fa-pen"></i>
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ color: '#dc2626' }}
                              title="Delete Client"
                              onClick={() => handleDeleteClient(c)}
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={safePage}
              totalItems={filteredClients.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )
      ) : filteredProfiles.length === 0 ? (
        <p style={{ color: '#666' }}>No matching registered accounts found.</p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #eee' }}>
                  <th style={{ padding: '10px' }}>Name</th>
                  <th style={{ padding: '10px' }}>Role</th>
                  <th style={{ padding: '10px' }}>Email</th>
                  <th style={{ padding: '10px' }}>Contact #</th>
                  <th style={{ padding: '10px' }}>Facebook</th>
                  <th style={{ padding: '10px' }}>Orders</th>
                  <th style={{ padding: '10px' }}>Paid Spent</th>
                  <th style={{ padding: '10px' }}>CRM</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProfiles.map((u) => {
                  const st = getProfileStats(u.id);
                  const alreadySaved = linkedProfileIds.has(u.id);
                  return (
                    <tr key={u.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                      <td style={{ padding: '10px', fontWeight: 600 }}>{u.full_name || '—'}</td>
                      <td style={{ padding: '10px' }}>
                        <span
                          className={`status-pill ${
                            u.role === 'admin' ? 'status-paid' : 'status-in_progress'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td style={{ padding: '10px' }}>{u.email}</td>
                      <td style={{ padding: '10px' }}>{u.contact_number || '—'}</td>
                      <td style={{ padding: '10px' }}>{u.fb_name || '—'}</td>
                      <td style={{ padding: '10px' }}>{st.ordersCount}</td>
                      <td style={{ padding: '10px', fontWeight: 600 }}>
                        ₱{st.paidTotal.toLocaleString()}
                      </td>
                      <td style={{ padding: '10px' }}>
                        {alreadySaved ? (
                          <span className="status-pill status-paid">In Directory</span>
                        ) : (
                          <button
                            type="button"
                            className="btn-small"
                            onClick={() => handleImportProfile(u)}
                          >
                            + Save to Clients
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={safePage}
            totalItems={filteredProfiles.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </>
      )}

      {/* Locked Client Modal */}
      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h2 style={{ fontSize: '2rem', margin: 0 }}>
                {form.id ? 'Edit Client' : 'Add New Client'}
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

            <form onSubmit={handleSaveClient} className="modal-body">
              {formError && <div className="alert alert-error">{formError}</div>}

              <div className="form-group">
                <label>Full Name / Client Alias *</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Juan Dela Cruz"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '14px',
                }}
              >
                <div className="form-group">
                  <label>Contact Number (GCash / Mobile)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="09XX XXX XXXX"
                    value={form.contact_number}
                    onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="client@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Facebook Name / Profile Link</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. fb.com/clientprofile"
                  value={form.fb_name}
                  onChange={(e) => setForm({ ...form, fb_name: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Link to Website Account (Optional)</label>
                <select
                  className="form-control"
                  value={form.profile_id}
                  onChange={(e) => setForm({ ...form, profile_id: e.target.value })}
                >
                  <option value="">-- Not linked --</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || p.email} ({p.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Notes</label>
                <textarea
                  rows="2"
                  className="form-control"
                  placeholder="Preferred style, pilot page name, etc."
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
                  {saving ? 'Saving...' : form.id ? 'Update Client' : 'Save Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}