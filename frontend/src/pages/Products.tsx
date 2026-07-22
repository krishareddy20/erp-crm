import { useEffect, useState } from 'react';
import { api } from '../api/client';

interface Product {
  id: string; name: string; sku: string; category?: string;
  unitPrice: string; currentStock: number; minStock: number; location?: string;
}

const emptyForm = { name: '', sku: '', category: '', unitPrice: '', currentStock: '0', minStock: '0', location: '' };

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Movement modal state
  const [movementProduct, setMovementProduct] = useState<Product | null>(null);
  const [movementQty, setMovementQty] = useState('');
  const [movementType, setMovementType] = useState<'IN' | 'OUT'>('IN');
  const [movementReason, setMovementReason] = useState('');
  const [movementError, setMovementError] = useState('');

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (lowStockOnly) params.set('lowStock', 'true');
    const res = await api.get(`/products?${params.toString()}`);
    setProducts(res.data.data);
    setLoading(false);
  }

  useEffect(() => { load(); }, [search, lowStockOnly]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/products', {
        ...form,
        unitPrice: parseFloat(form.unitPrice),
        currentStock: parseInt(form.currentStock, 10),
        minStock: parseInt(form.minStock, 10),
      });
      setShowModal(false);
      setForm(emptyForm);
      load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create product');
    }
  }

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    setMovementError('');
    try {
      await api.post(`/products/${movementProduct!.id}/stock-movements`, {
        quantity: parseInt(movementQty, 10),
        movementType,
        reason: movementReason,
      });
      setMovementProduct(null);
      setMovementQty('');
      setMovementReason('');
      load();
    } catch (err: any) {
      setMovementError(err.response?.data?.message || 'Failed to record stock movement');
    }
  }

  return (
    <div>
      <div className="toolbar">
        <input placeholder="Search name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          Low stock only
        </label>
        <button className="btn" onClick={() => setShowModal(true)}>+ Add Product</button>
      </div>

      <div className="card">
        {loading ? <p>Loading…</p> : (
          <table>
            <thead>
              <tr><th>Name</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Min Stock</th><th>Location</th><th></th></tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{p.sku}</td>
                  <td>{p.category || '—'}</td>
                  <td>₹{p.unitPrice}</td>
                  <td style={{ color: p.currentStock <= p.minStock ? '#e0453f' : undefined, fontWeight: p.currentStock <= p.minStock ? 700 : 400 }}>
                    {p.currentStock} {p.currentStock <= p.minStock && '⚠'}
                  </td>
                  <td>{p.minStock}</td>
                  <td>{p.location || '—'}</td>
                  <td>
                    <button className="btn secondary" onClick={() => setMovementProduct(p)}>Adjust Stock</button>
                  </td>
                </tr>
              ))}
              {products.length === 0 && <tr><td colSpan={8} style={{ textAlign: 'center', color: '#6b7280' }}>No products found</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAdd}>
            <h3>Add Product</h3>
            <label>Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label>SKU / Code *</label>
            <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            <label>Category</label>
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <label>Unit Price *</label>
            <input required type="number" step="0.01" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />
            <label>Opening Stock</label>
            <input type="number" value={form.currentStock} onChange={(e) => setForm({ ...form, currentStock: e.target.value })} />
            <label>Minimum Stock Alert</label>
            <input type="number" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} />
            <label>Warehouse / Location</label>
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            {error && <div className="error-text">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn" type="submit">Save Product</button>
            </div>
          </form>
        </div>
      )}

      {movementProduct && (
        <div className="modal-backdrop" onClick={() => setMovementProduct(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={handleMovement}>
            <h3>Adjust Stock — {movementProduct.name}</h3>
            <p style={{ color: '#6b7280', fontSize: 13 }}>Current stock: {movementProduct.currentStock}</p>
            <label>Movement Type</label>
            <select value={movementType} onChange={(e) => setMovementType(e.target.value as 'IN' | 'OUT')}>
              <option value="IN">IN (stock received)</option>
              <option value="OUT">OUT (stock removed)</option>
            </select>
            <label>Quantity *</label>
            <input required type="number" min={1} value={movementQty} onChange={(e) => setMovementQty(e.target.value)} />
            <label>Reason</label>
            <input value={movementReason} onChange={(e) => setMovementReason(e.target.value)} placeholder="e.g. purchase order received, damaged goods" />
            {movementError && <div className="error-text">{movementError}</div>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setMovementProduct(null)}>Cancel</button>
              <button className="btn" type="submit">Save Movement</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
