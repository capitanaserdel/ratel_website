import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import crypto from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORIES = ['Billing', 'Service quality', 'Network', 'Data privacy', 'Staff conduct', 'Other'];
const LIMIT = 5; // complaints per IP per hour
const WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, max);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function reference() {
  const d = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, ''); // WAT date
  const code = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `RPC-${d}-${code}`;
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }

  // Honeypot: real visitors never fill this hidden field.
  if (clean(body.company, 100)) return NextResponse.json({ reference: reference() });

  const name = clean(body.name, 100);
  const phone = clean(body.phone, 20);
  const email = clean(body.email, 120);
  const account = clean(body.account, 40);
  const category = CATEGORIES.includes(body.category) ? body.category : 'Other';
  const message = clean(body.message, 3000);

  if (name.length < 2) return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
  if (!/^\+?[0-9 ]{7,20}$/.test(phone)) return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
  if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) return NextResponse.json({ error: 'Please enter a valid email address, or leave it empty.' }, { status: 400 });
  if (message.length < 10) return NextResponse.json({ error: 'Please describe your complaint in a little more detail.' }, { status: 400 });

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  if (limited(ip)) return NextResponse.json({ error: 'Too many complaints sent from this connection. Please try again later or call 02064700000.' }, { status: 429 });

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.error('[complaint] SMTP is not configured');
    return NextResponse.json({ error: 'We could not send your complaint right now. Please call 02064700000 or email info@ratelplus.net.' }, { status: 503 });
  }

  const port = Number(SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS }, connectionTimeout: 15000 });
  const from = `"${process.env.EMAIL_FROM_NAME || 'Ratel Plus Customer Care'}" <${process.env.EMAIL_FROM || 'customercare@ratelplus.net'}>`;
  const to = process.env.COMPLAINTS_TO || 'info@ratelplus.net';
  const ref = reference();
  const received = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' });

  const row = (k, v) => `<tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold;white-space:nowrap">${k}</td><td style="padding:6px 12px;border:1px solid #ddd">${v}</td></tr>`;
  const staffHtml = `<p>A new complaint was submitted on ratelplus.net.ng.</p>
<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">
${row('Reference', ref)}${row('Received', `${received} (WAT)`)}${row('Category', esc(category))}${row('Name', esc(name))}${row('Phone', esc(phone))}${row('Email', esc(email) || 'not given')}${row('Ratel number / account', esc(account) || 'not given')}${row('Complaint', esc(message).replace(/\n/g, '<br>'))}
</table>
<p style="font-size:13px;color:#555">Under the Consumer Code of Practice: acknowledge within 24 hours, resolve within 7 working days, escalate to the Compliance Officer on day 8.</p>`;

  try {
    await transporter.sendMail({ from, to, replyTo: email || undefined, subject: `Complaint ${ref} — ${category} — ${name}`, html: staffHtml });
  } catch (err) {
    console.error('[complaint] send failed', err?.code || err?.message);
    return NextResponse.json({ error: 'We could not send your complaint right now. Please call 02064700000 or email info@ratelplus.net.' }, { status: 502 });
  }

  let acknowledged = false;
  if (email) {
    try {
      await transporter.sendMail({
        from, to: email, replyTo: to,
        subject: `We received your complaint — reference ${ref}`,
        html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">
<p>Dear ${esc(name)},</p>
<p>We have received your complaint. Your reference number is <strong>${ref}</strong>. Please quote it whenever you contact us about this complaint.</p>
<p><strong>What happens next</strong><br>We will investigate and tell you the outcome within 7 working days. If it is still open after that, our Compliance Officer will give a final resolution within 14 working days of your complaint. If you remain unsatisfied, you may escalate to the Nigerian Communications Commission on 622 (toll-free).</p>
<p><strong>Your complaint (${esc(category)})</strong><br>${esc(message).replace(/\n/g, '<br>')}</p>
<p>To follow up: call 02064700000, 02064700001 or 02064700002, or reply to this email.</p>
<p>Ratel Plus Customer Care</p></div>`,
      });
      acknowledged = true;
    } catch (err) {
      console.error('[complaint] acknowledgement failed', err?.code || err?.message);
    }
  }

  return NextResponse.json({ reference: ref, acknowledged });
}
