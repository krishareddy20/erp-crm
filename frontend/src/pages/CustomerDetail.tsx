import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api/client';

export default function CustomerDetail() {
  const { id } = useParams();
  const [customer, setCustomer] = useState<any>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const res = await api.get(`/customers/${id}`);
    setCustomer(res.data.data);
  }

  useEffect(() => { load(); }, [id]);

  async function addFollowUp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/customers/${id}/follow-ups`, { note });
      setNote('');
      load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to add follow-up');
    }
  }

  if (!customer) return <div className="card">Loading…</div>;

  return (
    <div>
      <Link to="/customers">&larr; Back to customers</Link>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>{customer.name}</h2>
        <p style={{ color: '#6b7280' }}>{customer.businessName}</p>
        <div className="grid-2">
          <div><strong>Mobile:</strong> {customer.mobile}</div>
          <div><strong>Email:</strong> {customer.email || '—'}</div>
          <div><strong>GST:</strong> {customer.gstNumber || '—'}</div>
          <div><strong>Type:</strong> {customer.customerType}</div>
          <div><strong>Status:</strong> <span className={`badge ${customer.status.toLowerCase()}`}>{customer.status}</span></div>
          <div><strong>Follow-up:</strong> {customer.followUpDate ? new Date(customer.followUpDate).toLocaleDateString() : '—'}</div>
        </div>
        <p style={{ marginTop: 12 }}><strong>Address:</strong> {customer.address || '—'}</p>
        <p><strong>Notes:</strong> {customer.notes || '—'}</p>
      </div>

      <div className="card">
        <h3>Follow-up History</h3>
        <form onSubmit={addFollowUp} style={{ marginBottom: 16 }}>
          <label>Add a follow-up note</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} required />
          {error && <div className="error-text">{error}</div>}
          <button className="btn" style={{ marginTop: 10 }}>Add Note</button>
        </form>
        <table>
          <thead><tr><th>Date</th><th>Note</th></tr></thead>
          <tbody>
            {customer.followUps?.map((f: any) => (
              <tr key={f.id}><td>{new Date(f.createdAt).toLocaleString()}</td><td>{f.note}</td></tr>
            ))}
            {(!customer.followUps || customer.followUps.length === 0) && (
              <tr><td colSpan={2} style={{ textAlign: 'center', color: '#6b7280' }}>No follow-ups yet</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Related Challans</h3>
        <table>
          <thead><tr><th>Number</th><th>Status</th><th>Total Qty</th></tr></thead>
          <tbody>
            {customer.challans?.map((c: any) => (
              <tr key={c.id}><td>{c.challanNumber}</td><td><span className={`badge ${c.status.toLowerCase()}`}>{c.status}</span></td><td>{c.totalQuantity}</td></tr>
            ))}
            {(!customer.challans || customer.challans.length === 0) && (
              <tr><td colSpan={3} style={{ textAlign: 'center', color: '#6b7280' }}>No challans yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
