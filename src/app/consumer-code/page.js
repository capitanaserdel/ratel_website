import React from 'react';
import Link from 'next/link';
import content from './content.json';
import ComplaintForm from './ComplaintForm';

export const metadata = {
  title: "Consumer Code of Practice | Ratel Plus Nigeria Limited",
  description: "Ratel Plus Individual Consumer Code of Practice: your rights as a customer, our service standards, billing practices and how to make a complaint, in line with the NCC Consumer Code of Practice Regulations 2007.",
};

const SITE = 'www.ratelplus.net.ng';
const fill = (s) => s.replaceAll('{SITE}', SITE);

const pStyle = { fontSize: '15px', lineHeight: '1.7', marginBottom: '15px', color: 'var(--text-muted)' };
const ulStyle = { fontSize: '15px', lineHeight: '1.7', marginBottom: '20px', paddingLeft: '20px', color: 'var(--text-muted)' };
const cell = { padding: '10px 12px', border: '1px solid var(--border-color)', verticalAlign: 'top', textAlign: 'left' };

function Block({ block }) {
  if (block.p) return <p style={pStyle}>{fill(block.p)}</p>;
  if (block.ul) {
    return (
      <ul style={ulStyle}>
        {block.ul.map((item, i) => <li key={i} style={{ marginBottom: '8px' }}>{fill(item)}</li>)}
      </ul>
    );
  }
  if (block.table) {
    return (
      <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
        <table style={{ width: '100%', minWidth: '560px', borderCollapse: 'collapse', fontSize: '14px', lineHeight: '1.6', color: 'var(--text-muted)' }}>
          <thead>
            <tr>
              {block.table.head.map((h, i) => (
                <th key={i} scope="col" style={{ ...cell, background: 'var(--primary)', color: '#fff', fontWeight: '700' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.table.rows.map((row, r) => (
              <tr key={r}>
                {row.map((c, i) => <td key={i} style={cell}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

export default function ConsumerCode() {
  const { contact } = content;
  return (
    <div>
      <div className="page-header">
        <div className="container">
          <ul className="breadcrumbs">
            <li><Link href="/">Home</Link></li>
            <li>Consumer Code of Practice</li>
          </ul>
          <h1 className="page-title">Consumer Code of Practice</h1>
        </div>
      </div>

      <section className="section-padding">
        <div className="container">
          <div className="main-grid">

            {/* Left Content Column */}
            <div>
              {/* How to complain */}
              <div
                id="how-to-complain"
                className="glass-panel"
                style={{ padding: '30px', borderRadius: 'var(--radius-lg)', marginBottom: '30px', border: '1px solid rgba(24, 73, 201, 0.25)' }}
              >
                <h2 style={{ fontSize: '22px', color: 'var(--text-main)', marginBottom: '10px', fontWeight: '800' }}>
                  <i className="bi bi-chat-left-text" style={{ color: 'var(--primary)', marginRight: '10px' }}></i>
                  How to make a complaint
                </h2>
                <p style={pStyle}>Complaints are free. You can reach us by phone at any time, by email, or at our office.</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                  <div>
                    <strong style={{ display: 'block', color: 'var(--text-main)', marginBottom: '6px' }}>Phone (24/7)</strong>
                    {contact.phones.map((p) => (
                      <a key={p} href={`tel:${p}`} style={{ display: 'block', fontSize: '15px', color: 'var(--primary)' }}>{p}</a>
                    ))}
                  </div>
                  <div>
                    <strong style={{ display: 'block', color: 'var(--text-main)', marginBottom: '6px' }}>Email</strong>
                    <a href={`mailto:${contact.email}`} style={{ fontSize: '15px', color: 'var(--primary)' }}>{contact.email}</a>
                  </div>
                  <div>
                    <strong style={{ display: 'block', color: 'var(--text-main)', marginBottom: '6px' }}>Office</strong>
                    <span style={{ fontSize: '14px', lineHeight: '1.6', color: 'var(--text-muted)' }}>{contact.address}</span>
                  </div>
                </div>
                <strong style={{ display: 'block', color: 'var(--text-main)', marginBottom: '8px' }}>What happens next</strong>
                <ul style={{ ...ulStyle, marginBottom: 0 }}>
                  {contact.timeline.map(([when, what]) => (
                    <li key={when} style={{ marginBottom: '6px' }}>
                      <strong style={{ color: 'var(--text-main)' }}>{when}:</strong> {what}
                    </li>
                  ))}
                </ul>
                <h3 id="complaint-form" style={{ fontSize: '18px', color: 'var(--text-main)', margin: '28px 0 6px', fontWeight: '700', scrollMarginTop: '100px' }}>Send a complaint online</h3>
                <p style={pStyle}>Fill in this form and we will give you a reference number straight away.</p>
                <ComplaintForm />
              </div>

              {/* The Code */}
              <div className="glass-panel" style={{ padding: '40px', borderRadius: 'var(--radius-lg)', marginBottom: '40px' }}>
                <h2 style={{ fontSize: '26px', color: 'var(--text-main)', marginBottom: '10px', fontWeight: '800' }}>{content.title}</h2>
                <p style={{ fontSize: '15px', color: 'var(--text-muted)', marginBottom: '8px' }}>{content.subtitle}</p>
                <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '30px' }}>{content.approved}</p>

                <h3 id="introduction" style={{ fontSize: '20px', color: 'var(--primary)', marginBottom: '15px', fontWeight: '700', scrollMarginTop: '100px' }}>Introduction</h3>
                {content.intro.map((p, i) => <p key={i} style={pStyle}>{p}</p>)}

                {content.sections.map((s) => (
                  <div key={s.id}>
                    <h3 id={s.id} style={{ fontSize: '20px', color: 'var(--primary)', marginTop: '40px', marginBottom: '15px', fontWeight: '700', scrollMarginTop: '100px' }}>
                      {s.num}. {s.title}
                    </h3>
                    {s.subs.map((sub, i) => (
                      <div key={i}>
                        {sub.h && (
                          <h4 style={{ fontSize: '16px', color: 'var(--text-main)', marginTop: '25px', marginBottom: '12px', fontWeight: '700' }}>{sub.h}</h4>
                        )}
                        {sub.blocks.map((b, j) => <Block key={j} block={b} />)}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Right Sidebar Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
              <nav className="glass-panel" style={{ padding: '30px' }} aria-label="On this page">
                <h3 style={{ fontSize: '18px', marginBottom: '15px' }}>On this page</h3>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '14px', lineHeight: '1.5' }}>
                  <li style={{ marginBottom: '10px' }}><a href="#how-to-complain" style={{ color: 'var(--primary)', fontWeight: '700' }}>How to make a complaint</a></li>
                  <li style={{ marginBottom: '10px' }}><a href="#introduction" style={{ color: 'var(--text-muted)' }}>Introduction</a></li>
                  {content.sections.map((s) => (
                    <li key={s.id} style={{ marginBottom: '10px' }}>
                      <a href={`#${s.id}`} style={{ color: 'var(--text-muted)' }}>{s.num}. {s.title}</a>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="glass-panel" style={{ padding: '30px', textAlign: 'center' }}>
                <div style={{ fontSize: '48px', color: 'var(--accent-green)', marginBottom: '15px' }}>
                  <i className="bi bi-patch-check-fill"></i>
                </div>
                <h3 style={{ fontSize: '18px', color: 'var(--text-main)', marginBottom: '10px' }}>NCC Consumer Code</h3>
                <p style={{ fontSize: '13px', lineHeight: '1.6', color: 'var(--text-muted)' }}>
                  This Code follows the Nigerian Communications Commission Consumer Code of Practice Regulations, 2007. If we cannot resolve your complaint, you may contact the NCC on 622 (toll-free).
                </p>
              </div>

              <div className="glass-panel" style={{ padding: '30px', textAlign: 'center' }}>
                <h3 style={{ fontSize: '18px', marginBottom: '20px' }}>Related</h3>
                <Link href="/privacy-policy" className="btn-secondary" style={{ fontSize: '14px', width: '100%' }}>
                  Privacy Policy
                </Link>
              </div>
            </div>

          </div>
        </div>
      </section>
    </div>
  );
}
