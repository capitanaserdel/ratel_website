'use client';

import React, { useState } from 'react';

const CATEGORIES = ['Billing', 'Service quality', 'Network', 'Data privacy', 'Staff conduct', 'Other'];
const label = { display: 'block', fontSize: '14px', fontWeight: '600', color: 'var(--text-main)', marginBottom: '6px' };
const hint = { fontWeight: '400', color: 'var(--text-muted)' };
const EMPTY = { name: '', phone: '', email: '', account: '', category: 'Billing', message: '', company: '' };

export default function ComplaintForm() {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/complaint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.reference) throw new Error(data.error || 'We could not send your complaint right now. Please call 02064700000.');
      setDone({ ...data, email: form.email });
      setForm(EMPTY);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" style={{ padding: '20px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--accent-green)', background: 'rgba(16, 185, 129, 0.08)' }}>
        <strong style={{ display: 'block', fontSize: '17px', color: 'var(--text-main)', marginBottom: '8px' }}>Complaint received</strong>
        <p style={{ fontSize: '15px', lineHeight: '1.7', color: 'var(--text-muted)', marginBottom: '8px' }}>
          Your reference number is <strong style={{ color: 'var(--text-main)', fontSize: '17px' }}>{done.reference}</strong>. Please write it down and quote it when you contact us.
        </p>
        <p style={{ fontSize: '14px', lineHeight: '1.7', color: 'var(--text-muted)', marginBottom: '12px' }}>
          {done.acknowledged ? `We have also emailed it to ${done.email}. ` : ''}We will tell you the outcome within 7 working days.
        </p>
        <button type="button" className="btn-secondary" style={{ fontSize: '14px' }} onClick={() => setDone(null)}>Send another complaint</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate={false}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' }}>
        <div>
          <label htmlFor="cf-name" style={label}>Full name</label>
          <input id="cf-name" className="form-input" required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={set('name')} />
        </div>
        <div>
          <label htmlFor="cf-phone" style={label}>Phone number</label>
          <input id="cf-phone" className="form-input" required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" value={form.phone} onChange={set('phone')} />
        </div>
        <div>
          <label htmlFor="cf-email" style={label}>Email <span style={hint}>(optional, for your reference number)</span></label>
          <input id="cf-email" className="form-input" type="email" maxLength={120} autoComplete="email" value={form.email} onChange={set('email')} />
        </div>
        <div>
          <label htmlFor="cf-account" style={label}>Ratel number or account <span style={hint}>(optional)</span></label>
          <input id="cf-account" className="form-input" maxLength={40} value={form.account} onChange={set('account')} />
        </div>
        <div>
          <label htmlFor="cf-category" style={label}>What is it about?</label>
          <select id="cf-category" className="form-input" value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c} style={{ color: '#111' }}>{c}</option>)}
          </select>
        </div>
      </div>
      <div style={{ marginBottom: '16px' }}>
        <label htmlFor="cf-message" style={label}>Your complaint</label>
        <textarea id="cf-message" className="form-input" required minLength={10} maxLength={3000} rows={5} value={form.message} onChange={set('message')} style={{ resize: 'vertical' }} />
      </div>
      {/* Honeypot: hidden from people, filled by bots */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', height: 0, overflow: 'hidden' }}>
        <label htmlFor="cf-company">Company</label>
        <input id="cf-company" tabIndex={-1} autoComplete="off" value={form.company} onChange={set('company')} />
      </div>
      {error && <p role="alert" style={{ fontSize: '14px', color: '#ef4444', marginBottom: '12px' }}>{error}</p>}
      <button type="submit" className="btn-primary" disabled={busy} style={{ fontSize: '15px', opacity: busy ? 0.7 : 1 }}>
        {busy ? 'Sending…' : 'Send complaint'}
      </button>
    </form>
  );
}
