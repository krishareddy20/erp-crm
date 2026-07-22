import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Link } from 'react-router-dom';

export default function Dashboard() {
  const [stats, setStats] = useState({ customers: 0, products: 0, lowStock: 0, challans: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [customersRes, productsRes, lowStockRes, challansRes] = await Promise.all([
        api.get('/customers?limit=1'),
        api.get('/products?limit=1'),
        api.get('/products?lowStock=true&limit=100'),
        api.get('/challans?limit=1'),
      ]);
      setStats({
        customers: customersRes.data.pagination.total,
        products: productsRes.data.pagination.total,
        lowStock: lowStockRes.data.data.length,
        challans: challansRes.data.pagination.total,
      });
      setLoading(false);
    }
    load();
  }, []);

  if (loading) return <div className="card">Loading dashboard…</div>;

  const cards = [
    { label: 'Total Customers', value: stats.customers, link: '/customers' },
    { label: 'Total Products', value: stats.products, link: '/products' },
    { label: 'Low Stock Alerts', value: stats.lowStock, link: '/products?lowStock=true' },
    { label: 'Sales Challans', value: stats.challans, link: '/challans' },
  ];

  return (
    <div className="grid-2">
      {cards.map((c) => (
        <Link key={c.label} to={c.link} className="card" style={{ display: 'block' }}>
          <div style={{ fontSize: 13, color: '#6b7280' }}>{c.label}</div>
          <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6 }}>{c.value}</div>
        </Link>
      ))}
    </div>
  );
}
