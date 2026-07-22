import { useEffect, useState } from 'react';
import { api } from '../api/client';

interface Challan {
  id: string; challanNumber: string; totalQuantity: number; status: string;
  customer: { name: string; mobile: string };
}
interface Customer { id: string; name: string; mobile: string; }
interface Product { id: string; name: string; sku: string; currentStock: number; unitPrice: string; }

export default function Challans() {
  const [challans, setChallans] = useState<Challan[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState<{ productId: string; quantity: string }[]>([{ productId: '', quantity: '1' }]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    const res = await api.get(`/challans?${params.toString()}`);
    setChallans(res.data.data);
    setLoading(false);
  }

  useEffect(() => { load(); }, [statusFilter]);

  async function openModal() {
    setShowModal(true);
    const [custRes, prodRes] = await Promise.all([
      api.get('/customers?limit=100'),
      api.get('/products?limit=100'),
    ]);
    setCustomers(custRes.data.data);
    setProducts(prodRes.data.data);
  }

  function updateItem(idx: number, field: 'productId' | 'quantity', value: string) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/challans', {
        customerId,
        items: items.map((i) => ({ productId: i.productId, quantity: parseInt(i.quantity, 10) })),
      });
      setShowModal(false);
      setCustomerId('');
      setItems([{ productId: '', quantity: '1' }]);
      load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create challan');
    }
  }

  async function handleConfirm(id: string) {
    setActionError('');
    try {
      await api.post(`/challans/${id}/confirm`);
      load();
    } catch (err: any) {
      setActionError(err.response?.data?.message || 'Failed to confirm challan');
    }
  }

  async function handleCancel(id: string) {
    setActionError('');
    try {
      await api.post(`/challans/${id}/cancel`);
      load();
    } catch (err: any) {
      setActionError(err.response?.data?.message || 'Failed to cancel challan');
    }
  }

  return (
    <div>
      <div className="toolbar">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <button className="btn" onClick={openModal}>+ New Challan</button>
      </div>

      {actionError && <div className="error-text" style={{ marginBottom: 12 }}>{actionError}</div>}

      <div className="card">
        {loading ? <p>Loading…</p> : (
          <table>
            <thead>
              <tr><th>Challan #</th><th>Customer</th><th>Total Qty</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {challans.map((c) => (
                <tr key={c.id}>
                  <td>{c.challanNumber}</td>
                  <td>{c.customer?.name}</td>
                  <td>{c.totalQuantity}</td>
                  <td><span className={`badge ${c.status.toLowerCase()}`}>{c.status}</span></td>
                  <td>
                    {c.status === 'DRAFT' && (
                      <>
                        <button className="btn" style={{ marginRight: 6 }} onClick={() => handleConfirm(c.id)}>Confirm</button>
                        <button className="btn danger" onClick={() => handleCancel(c.id)}>Cancel</button>
                      </>
                    )}
                    {c.status === 'CONFIRMED' && (
                      <button className="btn danger" onClick={() => handleCancel(c.id)}>Cancel &amp; Restock</button>
                    )}
                  </td>
                </tr>
              ))}
              {challans.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', color: '#6b7280' }}>No challans found</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <form className="modal" style={{ width: 600 }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <h3>New Sales Challan</h3>
            <label>Customer *</label>
            <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.mobile})</option>)}
            </select>

            <label>Products</label>
            {items.map((item, idx) => (
              <div className="item-row" key={idx}>
                <select required value={item.productId} onChange={(e) => updateItem(idx, 'productId', e.target.value)}>
                  <option value="">Select product…</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock: {p.currentStock}</option>)}
                </select>
                <input required type="number" min={1} placeholder="Qty" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} />
                <span style={{ fontSize: 12, color: '#6b7280' }}>
                  {products.find((p) => p.id === item.productId)?.unitPrice ? `₹${products.find((p) => p.id === item.productId)?.unitPrice}/unit` : ''}
                </span>
                <button type="button" className="btn secondary" onClick={() => setItems(items.filter((_, i) => i !== idx))}>✕</button>
              </div>
            ))}
            <button type="button" className="btn secondary" onClick={() => setItems([...items, { productId: '', quantity: '1' }])}>+ Add line item</button>

            {error && <div className="error-text">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn" type="submit">Save as Draft</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
