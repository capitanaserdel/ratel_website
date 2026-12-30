'use client';

import { lteEnabled, lteCheckout, localNumber } from '@/lib/lteRecharge.mjs';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

const CURRENCY = 'NGN';
// Payment calls go through this site (see app/api/portal) — same-site requests survive flaky mobile
// data and data-saver browsers far better than calling portal.ratelplus.net.ng directly.
const API = '/api/portal';
const NETWORK_MSG = 'Network problem. Please check your connection and tap Pay again.';

// Retries only network failures (no response at all), not answers from the server.
async function apiFetch(path, options = {}, retries = 2) {
  for (let i = 0; ; i++) {
    try {
      return await fetch(API + path, options);
    } catch {
      if (i >= retries) throw new Error(NETWORK_MSG);
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}
// Our Paystack account rejects charges below ₦100 ("No active channel"); OPay has no such floor.
const PAYSTACK_MIN_NGN = 100;

// Remember a payment in progress so that if the customer leaves for their bank/OPay app and the
// browser reloads the tab (or the Paystack popup closes on its own), we re-check it on return
// instead of showing an empty form that makes them think the payment failed.
const PENDING_KEY = 'ratel_pending_payment';
const PENDING_MAX_AGE_MS = 30 * 60 * 1000;
function savePending(p) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, at: Date.now() })); } catch { /* storage blocked */ }
}
function loadPending() {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
    if (p && p.reference && Date.now() - p.at < PENDING_MAX_AGE_MS) return p;
    localStorage.removeItem(PENDING_KEY);
  } catch { /* storage blocked */ }
  return null;
}
function clearPending() {
  try { localStorage.removeItem(PENDING_KEY); } catch { /* storage blocked */ }
}

// Approved prefix list for validation
const APPROVED_PREFIXES = [
  '0206470', '0209701', '0209702', '0209703', '0209704', 
  '0209705', '0209706', '0209707', '0209708', '0209709', '0209710'
];

export default function BuyAirtime() {
  const { t } = useLanguage();
  const [formData, setFormData] = useState({
    fname: '',
    sname: '',
    email: '',
    amount: '',
    ratelnumber: ''
  });

  const [errors, setErrors] = useState({});
  const [rechargeType, setRechargeType] = useState('others'); // 'self' | 'others'
  const [savedUser, setSavedUser] = useState(null);
  const [saveDetailsOnPay, setSaveDetailsOnPay] = useState(true);
  const [generatedRef, setGeneratedRef] = useState('');
  const [paidAmount, setPaidAmount] = useState(0);

  // Overlay & Payment checkout states
  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentPending, setPaymentPending] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [processingGateway, setProcessingGateway] = useState(null); // 'paystack' | 'opay' | 'verifying' | null

  // Polls vos-portal's /api/payments/verify/:reference until it reports the airtime as
  // credited, or gives up. The verify endpoint is self-healing (it actively re-checks
  // with the provider if still pending), so this is mostly covering the case where the
  // provider itself hasn't confirmed the charge yet.
  const pollCredit = async (reference, { attempts = 5, delayMs = 4000 } = {}) => {
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await apiFetch(`/payments/verify/${reference}`, {}, 1);
        const json = await res.json();
        if (json?.data?.rechargeApplied) {
          return { credited: true, amountNGN: json.data.amountNGN || 0 };
        }
      } catch (err) {
        console.error('Credit check failed:', err);
      }
      if (i < attempts - 1) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    return { credited: false, amountNGN: null };
  };

  // While the pending screen is up, keep checking quietly and flip to success once credited.
  useEffect(() => {
    if (!paymentPending || !generatedRef) return;
    let stopped = false;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (stopped) return;
      if (Date.now() - started > PENDING_MAX_AGE_MS) { clearInterval(timer); return; }
      const { credited, amountNGN } = await pollCredit(generatedRef, { attempts: 1 });
      if (credited && !stopped) {
        clearInterval(timer);
        clearPending();
        if (amountNGN) setPaidAmount(amountNGN);
        setPaymentPending(false);
        setPaymentSuccess(true);
      }
    }, 10000);
    return () => { stopped = true; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentPending, generatedRef]);

  useEffect(() => {
    try {
      // Check parameters from url (quick widget query)
      const params = new URLSearchParams(window.location.search);
      // `number` is what the mobile app sends (via ratelplus.net/pay.php → airtime.php).
      const queryPhone = params.get('phone') || params.get('number');
      const queryAmount = params.get('amount');
      const queryStatus = params.get('status');
      const queryReference = params.get('reference');

      // Always finish a VOS payment return on this page.
      const lte = lteCheckout(queryPhone, queryAmount);
      if (lte && !queryStatus && !queryReference) {
        window.location.replace(lte);
        return;
      }

      // Returning from OPay's hosted checkout (status=success) does NOT mean the
      // airtime was actually credited yet - that happens async via OPay's webhook.
      // Confirm against the backend before showing a success message.
      if (queryStatus === 'success') {
        if (queryReference) {
          setGeneratedRef(queryReference);
          setProcessingGateway('verifying');
          pollCredit(queryReference, { attempts: 6, delayMs: 4000 })
            .then(({ credited, amountNGN }) => {
              setProcessingGateway(null);
              if (amountNGN) setPaidAmount(amountNGN);
              window.history.replaceState({}, '', window.location.pathname);
              if (credited) {
                clearPending();
                setPaymentSuccess(true);
              } else {
                setPaymentPending(true);
              }
            });
        } else {
          setPaymentPending(true);
        }
      } else {
        // Came back (or the tab reloaded) while a payment was in progress: re-check it.
        const pending = loadPending();
        if (pending) {
          setGeneratedRef(pending.reference);
          if (pending.amount) setPaidAmount(pending.amount);
          setProcessingGateway('verifying');
          pollCredit(pending.reference, { attempts: 2, delayMs: 2000 }).then(({ credited, amountNGN }) => {
            setProcessingGateway(null);
            if (amountNGN) setPaidAmount(amountNGN);
            if (credited) {
              clearPending();
              setPaymentSuccess(true);
            } else {
              setPaymentPending(true);
            }
          });
        }
      }

      const stored = localStorage.getItem('ratel_user');
      let user = null;
      if (stored) {
        user = JSON.parse(stored);
        setSavedUser(user);
      }

      // Digits only, and +234/234 → 0, so "+234 209 707 0003" matches "02097070003".
      const normalizePhone = (n) => {
        const d = String(n || '').replace(/\D/g, '');
        return d.length === 13 && d.startsWith('234') ? `0${d.slice(3)}` : d;
      };

      if (queryPhone || queryAmount) {
        const cleanPhone = normalizePhone(queryPhone);
        const cleanAmount = queryAmount || '';
        const isValid = cleanPhone.length === 11 && APPROVED_PREFIXES.some(pref => cleanPhone.startsWith(pref));
        const isAmtValid = parseInt(cleanAmount, 10) > 0;
        const isOwnNumber = !!user && !!cleanPhone && normalizePhone(user.ratelnumber) === cleanPhone;

        setFormData({
          fname: user ? user.fname : '',
          sname: user ? user.lname : '',
          email: user ? user.email : '',
          amount: cleanAmount,
          ratelnumber: cleanPhone
        });

        // The app opens this page with only ?number= (no amount), so the saved customer's own
        // number must land on "Recharging for Myself" whether or not an amount was passed.
        setRechargeType(isOwnNumber || (!cleanPhone && user) ? 'self' : 'others');

        if (isValid && isAmtValid && user) {
          const ref = Math.floor(10000000 + Math.random() * 90000000).toString();
          setGeneratedRef(ref);
          setShowCheckout(true);
        }
      } else if (user) {
        setRechargeType('self');
        setFormData(prev => ({
          ...prev,
          fname: user.fname || '',
          sname: user.lname || '',
          email: user.email || '',
          ratelnumber: user.ratelnumber || ''
        }));
      } else {
        setRechargeType('others');
      }
    } catch (e) {
      console.error('Failed to parse query parameters or localStorage:', e);
    }
  }, []);

  // Validate number format based on Approved Prefix list
  const validateRatelNumber = (number) => {
    if (number.length !== 11) return false;
    return APPROVED_PREFIXES.some(pref => number.startsWith(pref));
  };

  const generateReference = () => {
    const ref = Math.floor(10000000 + Math.random() * 90000000).toString();
    setGeneratedRef(ref);
    return ref;
  };

  // ─── Input Handling ───────────────────────────────────────────────────────
  const handleInputChange = (e) => {
    const { name } = e.target;
    const value = name === 'ratelnumber' ? localNumber(e.target.value) : e.target.value;

    // Reject non-numeric input for amount and phone
    if ((name === 'amount' || name === 'ratelnumber') && value !== '' && !/^\d+$/.test(value)) {
      return;
    }

    setFormData(prev => ({ ...prev, [name]: value }));

    // Real-time validation
    if (name === 'ratelnumber') {
      if (value.length === 11 && !lteCheckout(value) && !validateRatelNumber(value)) {
        setErrors(prev => ({
          ...prev,
          ratelnumber: 'Invalid prefix! Must start with: 0206470 or 0209701-0209710'
        }));
      } else {
        setErrors(prev => { const c = { ...prev }; delete c.ratelnumber; return c; });
      }
    }

    if (name === 'amount') {
      const amtVal = parseInt(value, 10);
      if (amtVal <= 0) {
        setErrors(prev => ({ ...prev, amount: 'Please enter a valid amount' }));
      } else {
        setErrors(prev => { const c = { ...prev }; delete c.amount; return c; });
      }
    }
  };

  // ─── Form Submission & Validation ─────────────────────────────────────────
  const handleSubmit = (e) => {
    e.preventDefault();
    const lte = lteCheckout(finalPhone, formData.amount);
    if (lte) {
      window.location.assign(lte);
      return;
    }
    const activeErrors = {};

    const amt = parseInt(formData.amount, 10);
    if (!formData.amount || isNaN(amt) || amt <= 0) {
      activeErrors.amount = 'Please enter a valid amount';
    }

    if (rechargeType === 'others') {
      if (!formData.fname.trim()) activeErrors.fname = 'First name is required';
      if (!formData.sname.trim()) activeErrors.sname = 'Surname is required';
      if (!formData.email.trim()) activeErrors.email = 'Email address is required';
      if (!validateRatelNumber(formData.ratelnumber)) {
        activeErrors.ratelnumber = 'Ratel Number must start with: 0206470 or 0209701-0209710';
      }
    }

    if (Object.keys(activeErrors).length > 0) {
      setErrors(activeErrors);
      return;
    }

    setErrors({});
    generateReference();

    // Never save a recipient's details as "myself" — that causes the next visitor to
    // accidentally recharge the wrong number. Recipients go to a separate key that is
    // never auto-loaded as the self profile.
    if (rechargeType === 'others' && saveDetailsOnPay) {
      try {
        localStorage.setItem('ratel_last_other', JSON.stringify({
          fname: formData.fname,
          lname: formData.sname,
          email: formData.email,
          ratelnumber: formData.ratelnumber
        }));
      } catch (err) {
        console.error('Failed to save recipient details:', err);
      }
    }

    setShowCheckout(true);
  };

  // ─── secure Paystack Checkout ──────────────────────────────────────────────
  const handlePayWithPaystack = async () => {
    if ((parseInt(formData.amount, 10) || 0) < PAYSTACK_MIN_NGN) {
      setPaymentError(t('Paystack payments must be at least ₦100. Please use OPay for smaller amounts.'));
      return;
    }
    setPaymentError('');
    setProcessingGateway('paystack');
    setPaidAmount(parseInt(formData.amount, 10) || 0);

    // Determine final billing details
    const finalPhone = rechargeType === 'self' && savedUser ? savedUser.ratelnumber : formData.ratelnumber;
    if (!validateRatelNumber(localNumber(finalPhone))) {
      setProcessingGateway(null);
      setShowCheckout(false);
      return;
    }
    const finalEmail = rechargeType === 'self' && savedUser ? savedUser.email : formData.email;
    const finalFname = rechargeType === 'self' && savedUser ? savedUser.fname : formData.fname;
    const finalLname = rechargeType === 'self' && savedUser ? savedUser.lname : formData.sname;

    try {
      // 1. Ask vos-portal to resolve the Ratel number to a VOS3000 account and
      // initialize a Paystack transaction server-side.
      const initRes = await apiFetch('/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'PAYSTACK',
          amountNGN: parseInt(formData.amount, 10),
          ratelNumber: finalPhone,
          customerEmail: finalEmail,
          customerName: `${finalFname} ${finalLname}`.trim(),
        }),
      });
      const initJson = await initRes.json();
      if (!initJson.success) {
        if (initRes.status === 404) {
          setErrors(prev => ({ ...prev, ratelnumber: initJson.error }));
          setShowCheckout(false);
        }
        throw new Error(initJson.error || 'Failed to initialize payment.');
      }

      const { reference, accessCode } = initJson.data;
      setGeneratedRef(reference);
      savePending({ reference, provider: 'PAYSTACK', amount: parseInt(formData.amount, 10) || 0 });

      // 2. Resume the server-initialized transaction in the inline popup (keeps the
      // existing inline UX, but the transaction itself is now created and tracked
      // by vos-portal, not the client).
      const { default: PaystackPop } = await import('@paystack/inline-js');
      const popup = new PaystackPop();
      popup.resumeTransaction(accessCode, {
        onSuccess: async () => {
          setProcessingGateway('verifying');
          const { credited, amountNGN } = await pollCredit(reference, { attempts: 5, delayMs: 4000 });
          if (amountNGN) setPaidAmount(amountNGN);
          setProcessingGateway(null);
          setShowCheckout(false);
          if (credited) {
            clearPending();
            setPaymentSuccess(true);
          } else {
            setPaymentPending(true);
          }
        },
        // The popup also "cancels" when it closes after a bank / OPay-app transfer, even though
        // the money went through. Check before telling the customer it failed.
        onCancel: async () => {
          setProcessingGateway('verifying');
          const { credited, amountNGN } = await pollCredit(reference, { attempts: 3, delayMs: 3000 });
          setProcessingGateway(null);
          if (amountNGN) setPaidAmount(amountNGN);
          setShowCheckout(false);
          if (credited) {
            clearPending();
            setPaymentSuccess(true);
          } else {
            setPaymentPending(true);
          }
        }
      });
    } catch (err) {
      setProcessingGateway(null);
      setPaymentError(err.message === NETWORK_MSG ? NETWORK_MSG : 'Failed to initialize payment: ' + err.message);
    }
  };

  // ─── secure OPay Checkout (hosted checkout, opened in a new tab) ───────────
  const handlePayWithOpay = async (e) => {
    e.preventDefault();
    setPaymentError('');
    setProcessingGateway('opay');
    setPaidAmount(parseInt(formData.amount, 10) || 0);

    const finalPhone = rechargeType === 'self' && savedUser ? savedUser.ratelnumber : formData.ratelnumber;
    if (!validateRatelNumber(localNumber(finalPhone))) {
      setProcessingGateway(null);
      setShowCheckout(false);
      return;
    }
    const finalEmail = rechargeType === 'self' && savedUser ? savedUser.email : formData.email;
    const finalFname = rechargeType === 'self' && savedUser ? savedUser.fname : formData.fname;
    const finalLname = rechargeType === 'self' && savedUser ? savedUser.lname : formData.sname;

    try {
      const initRes = await apiFetch('/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'OPAY',
          amountNGN: parseInt(formData.amount, 10),
          ratelNumber: finalPhone,
          customerEmail: finalEmail,
          customerName: `${finalFname} ${finalLname}`.trim(),
        }),
      });
      const initJson = await initRes.json();
      if (!initJson.success) {
        if (initRes.status === 404) {
          setErrors(prev => ({ ...prev, ratelnumber: initJson.error }));
          setShowCheckout(false);
        }
        throw new Error(initJson.error || 'Failed to initialize payment.');
      }

      const { reference, checkoutUrl } = initJson.data;
      setGeneratedRef(reference);
      savePending({ reference, provider: 'OPAY', amount: parseInt(formData.amount, 10) || 0 });
      // Same-tab redirect. A new tab opened after the async call above is blocked by iOS Safari
      // (and some Android browsers). OPay returns the customer to /airtime?status=success&reference=…
      // where the payment is verified; the saved pending payment covers any other way back.
      window.location.assign(checkoutUrl);
    } catch (err) {
      setProcessingGateway(null);
      setPaymentError(err.message === NETWORK_MSG ? NETWORK_MSG : 'Failed to initialize payment: ' + err.message);
    }
  };

  // Manual confirm button for the OPay tab — actively re-checks rather than blindly
  // trusting that the customer actually completed payment in the other tab.
  const handleConfirmOpayPayment = async () => {
    if (!generatedRef) return;
    setProcessingGateway('verifying');
    const { credited, amountNGN } = await pollCredit(generatedRef, { attempts: 3, delayMs: 3000 });
    if (amountNGN) setPaidAmount(amountNGN);
    setProcessingGateway(null);
    setShowCheckout(false);
    if (credited) {
      clearPending();
      setPaymentSuccess(true);
    } else {
      setPaymentPending(true);
    }
  };

  const finalPhone = rechargeType === 'self' && savedUser ? savedUser.ratelnumber : formData.ratelnumber;
  const finalEmail = rechargeType === 'self' && savedUser ? savedUser.email : formData.email;
  const finalFname = rechargeType === 'self' && savedUser ? savedUser.fname : formData.fname;
  const finalLname = rechargeType === 'self' && savedUser ? savedUser.lname : formData.sname;

  // ─── SUCCESS SCREEN ───────────────────────────────────────────────────────
  if (paymentSuccess) {
    return (
      <div>


        <section className="section-padding">
          <div className="container">
            <div className="glass-panel form-card" style={{ maxWidth: '650px', margin: '0 auto', textAlign: 'center', padding: '50px 30px' }}>
              <div style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.1)',
                color: 'var(--accent-green)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '42px',
                marginBottom: '24px',
                boxShadow: '0 0 20px rgba(16, 185, 129, 0.2)',
                animation: 'pulse 2s infinite ease-in-out'
              }}>
                <i className="bi bi-wallet2" />
              </div>

              <h2 style={{ fontSize: '30px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '14px' }}>
                {t('Recharge Confirmed!')}
              </h2>

              <p style={{ fontSize: '15px', color: 'var(--text-muted)', lineHeight: '1.8', marginBottom: '30px' }}>
                {t('Thank you. Your payment of ₦{amount} for Ratel line {phone} has been successfully processed. The airtime credits will be loaded on your account in under 5 minutes.').replace('{amount}', (paidAmount || parseInt(formData.amount, 10) || 0).toLocaleString()).replace('{phone}', finalPhone || generatedRef)}
              </p>

              <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
                <Link href="/" className="btn-primary" style={{ padding: '12px 30px' }}>
                  {t('Return Home')}
                </Link>
                <button onClick={() => { setPaymentSuccess(false); setFormData(p => ({ ...p, amount: '' })); }} className="btn-secondary" style={{ padding: '12px 30px' }}>
                  {t('Recharge Again')}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ─── PENDING SCREEN (paid, but credit not yet confirmed) ───────────────────
  if (paymentPending) {
    return (
      <div>
        <section className="section-padding">
          <div className="container">
            <div className="glass-panel form-card" style={{ maxWidth: '650px', margin: '0 auto', textAlign: 'center', padding: '50px 30px' }}>
              <div style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                background: 'rgba(245, 158, 11, 0.1)',
                color: '#f59e0b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '42px',
                marginBottom: '24px'
              }}>
                <i className="bi bi-hourglass-split" />
              </div>

              <h2 style={{ fontSize: '30px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '14px' }}>
                {t('Confirming Your Payment...')}
              </h2>

              <p style={{ fontSize: '15px', color: 'var(--text-muted)', lineHeight: '1.8', marginBottom: '12px' }}>
                {t("If you completed the payment, your airtime will be credited automatically, usually within a few minutes. Please don't pay again. This page will update by itself once it's confirmed.")}
              </p>
              <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: '1.8', marginBottom: '30px' }}>
                {t("If you didn't finish paying, tap Recharge Again. If the airtime hasn't arrived after 15 minutes, contact support with this reference: {ref}").replace('{ref}', generatedRef)}
              </p>

              <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
                <Link href="/" className="btn-primary" style={{ padding: '12px 30px' }}>
                  {t('Return Home')}
                </Link>
                <button onClick={() => { clearPending(); setPaymentPending(false); setFormData(p => ({ ...p, amount: '' })); }} className="btn-secondary" style={{ padding: '12px 30px' }}>
                  {t('Recharge Again')}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Background glow effects */}
      <div style={{
        position: 'absolute',
        top: '-10%',
        right: '-10%',
        width: '50vw',
        height: '50vw',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(24, 73, 201, 0.03) 0%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 0
      }} />



      <section className="section-padding" style={{ position: 'relative', zIndex: 1 }}>
        <div className="container">
          {/* Main Grid: Equal Height Desktop Layout */}
          <div className="airtime-layout">
            
            {/* Left Column - Guidelines (Equal Height) */}
            <div className="glass-panel form-card left-panel" style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '24px',
              height: '100%'
            }}>
              <div>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '14px',
                  background: 'var(--primary-glow)',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  marginBottom: '16px'
                }}>
                  <i className="bi bi-credit-card" />
                </div>
                <h3 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '8px' }}>
                  {t('Instant Recharge')}
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: '1.6' }}>
                  {t(lteEnabled ? 'Enter your number for LTE airtime and data or a VoIP recharge.' : 'Recharge your Ratel VoIP line instantly. Transactions connect directly to local secure payment networks.')}
                </p>
              </div>

              {/* illustrative image */}
              <div style={{
                borderRadius: 'var(--radius-sm)',
                overflow: 'hidden',
                border: '1px solid var(--border-color)',
                boxShadow: 'var(--shadow-sm)',
                flexGrow: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--bg-main)',
                minHeight: '180px'
              }}>
                <img src="/credit_cards.png" alt={t("Payment Cards")} style={{
                  width: '100%',
                  height: '100%',
                  maxHeight: '300px',
                  objectFit: 'contain',
                  display: 'block'
                }} />
              </div>

              <div style={{
                background: 'var(--bg-main)',
                padding: '16px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
                fontSize: '12.5px',
                color: 'var(--text-muted)',
                lineHeight: '1.6'
              }}>
                <h4 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)', marginBottom: '6px', textTransform: 'uppercase' }}>
                  {t('Approved prefixes:')}
                </h4>
                <p style={{ fontSize: '11px', margin: 0, fontFamily: 'monospace', color: 'var(--primary)', fontWeight: '600', overflowWrap: 'break-word', wordBreak: 'break-all' }}>
                  {lteEnabled && '0206473 (LTE), '}0206470, 0209701, 0209702, 0209703, 0209704, 0209705, 0209706, 0209707, 0209708, 0209709, 0209710
                </p>
              </div>
            </div>

            {/* Right Column - Form */}
            <div className="glass-panel form-card">
              <form onSubmit={handleSubmit}>
                <h3 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '24px' }}>
                  {t('Online Recharge Details')}
                </h3>

                {savedUser && rechargeType === 'others' && (
                  <div style={{ marginBottom: '24px' }}>
                    <button 
                      type="button" 
                      onClick={() => setRechargeType('self')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        cursor: 'pointer',
                        fontFamily: 'var(--font-title)',
                        fontWeight: '700',
                        fontSize: '13.5px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: 0
                      }}
                    >
                      <i className="bi bi-arrow-left-short" style={{ fontSize: '18px' }} /> {t('Switch back to recharging for myself')}
                    </button>
                  </div>
                )}

                {savedUser && rechargeType === 'self' ? (
                  /* Recharge Myself - Profile Box */
                  <div style={{
                    background: 'var(--primary-glow)',
                    border: '1px solid rgba(24, 73, 201, 0.15)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                    marginBottom: '28px',
                    flexWrap: 'wrap'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '50%',
                        background: 'var(--primary)',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: 'var(--font-title)',
                        fontSize: '18px',
                        fontWeight: '800'
                      }}>
                        {savedUser.fname ? savedUser.fname.charAt(0).toUpperCase() : 'R'}
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <h4 style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('Recharging for Myself')}</h4>
                        <p style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-main)', marginTop: '2px' }}>
                          {savedUser.fname} {savedUser.lname}
                        </p>
                        <p style={{ fontSize: '13px', color: 'var(--primary)', fontWeight: '600', marginTop: '2px' }}>
                          <i className="bi bi-telephone-fill" style={{ fontSize: '11px', marginRight: '4px' }} /> {savedUser.ratelnumber}
                        </p>
                      </div>
                    </div>
                    
                    <button 
                      type="button" 
                      onClick={() => {
                        setRechargeType('others');
                        setFormData({
                          fname: '',
                          sname: '',
                          email: '',
                          amount: formData.amount,
                          ratelnumber: ''
                        });
                      }}
                      style={{
                        background: 'none',
                        border: '1px solid var(--border-color)',
                        padding: '8px 14px',
                        borderRadius: 'var(--radius-sm)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        transition: 'var(--transition)'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover)'; e.currentTarget.style.borderColor = 'var(--border-hover)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                    >
                      <i className="bi bi-person-plus-fill" style={{ marginRight: '4px' }} /> {t('Recharge others')}
                    </button>
                  </div>
                ) : null}

                {rechargeType === 'others' && (
                    <div style={{ marginBottom: '20px' }}>
                      <label className="formLabel" style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>{t('Ratel Line Number *')}</label>
                      <input
                        type="tel"
                        name="ratelnumber"
                        value={formData.ratelnumber}
                        onChange={handleInputChange}
                        placeholder={t("Enter your Ratel number")}
                        maxLength={19}
                        className="form-input"
                        required
                      />
                      {errors.ratelnumber && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px', display: 'block' }}>{t(errors.ratelnumber)}</span>}
                    </div>
                )}
                {lteCheckout(finalPhone, formData.amount) ? (
                  <div>
                    <p style={{ marginBottom: '16px' }}>{t('Ratel LTE detected. Choose airtime or a data bundle on RatelPay.')}</p>
                    <button type="submit" className="btn-primary" style={{ width: '100%' }}>
                      {t('Continue to RatelPay')}
                    </button>
                  </div>
                ) : (
                <>
                <div style={{ marginBottom: '20px' }}>
                  <label className="formLabel" style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>
                    {t('Amount (₦) *')}
                  </label>
                  <input 
                    type="text" 
                    name="amount" 
                    value={formData.amount}
                    onChange={handleInputChange}
                    placeholder={t("Enter recharge amount")} 
                    className="form-input" 
                    style={{ fontSize: '17px', padding: '14px 18px', fontWeight: 'bold' }}
                    required 
                  />
                  {errors.amount && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px', display: 'block' }}>{t(errors.amount)}</span>}
                </div>

                {/* Additional profile fields for first time / recharging others */}
                {rechargeType === 'others' && (
                  <>
                    <div className="content-grid" style={{ marginBottom: '20px' }}>
                      <div>
                        <label className="formLabel" style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>{t('First Name *')}</label>
                        <input type="text" name="fname" value={formData.fname} onChange={handleInputChange} className="form-input" required />
                        {errors.fname && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px', display: 'block' }}>{t(errors.fname)}</span>}
                      </div>
                      <div>
                        <label className="formLabel" style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>{t('Surname *')}</label>
                        <input type="text" name="sname" value={formData.sname} onChange={handleInputChange} className="form-input" required />
                        {errors.sname && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px', display: 'block' }}>{t(errors.sname)}</span>}
                      </div>
                    </div>

                    <div style={{ marginBottom: '20px' }}>
                      <label className="formLabel" style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>{t('Email Address *')}</label>
                      <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="form-input" required />
                      {errors.email && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px', display: 'block' }}>{t(errors.email)}</span>}
                    </div>



                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '30px' }}>
                      <input 
                        type="checkbox" 
                        id="saveDetails" 
                        checked={saveDetailsOnPay}
                        onChange={(e) => setSaveDetailsOnPay(e.target.checked)}
                        style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                      />
                      <label htmlFor="saveDetails" style={{ fontSize: '13px', color: 'var(--text-muted)', cursor: 'pointer', userSelect: 'none' }}>
                        {t('Save details for faster future recharges')}
                      </label>
                    </div>
                  </>
                )}

                <div style={{ marginTop: '20px' }}>
                  <button type="submit" className="btn-primary" style={{ padding: '14px 45px', width: '100%', borderRadius: 'var(--radius-sm)' }}>
                    {t('Proceed to Payment')} <i className="bi bi-arrow-right-short" style={{ fontSize: '18px' }} />
                  </button>
                </div>
                </>
                )}
              </form>
            </div>

          </div>
        </div>
      </section>

      {/* ─── SECURE CHECKOUT OVERLAY DIALOG ────────────────────────────────── */}
      {showCheckout && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel form-card animate-fadeIn" style={{
            maxWidth: '500px',
            width: '100%',
            background: 'var(--bg-card)',
            boxShadow: 'var(--shadow-lg), var(--shadow-glow)',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowCheckout(false)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'var(--bg-main)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-main)',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: '18px',
                transition: 'var(--transition)'
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--text-muted)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
            >
              <i className="bi bi-x" />
            </button>

            <h3 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '18px' }}>
              {t('Billing Summary')}
            </h3>

            {paymentError && (
              <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid #ef4444', color: '#ef4444', padding: '12px', borderRadius: 'var(--radius-sm)', fontSize: '13px', marginBottom: '20px', textAlign: 'center' }}>
                <i className="bi bi-exclamation-triangle-fill" style={{ marginRight: '6px' }} />
                {t(paymentError)}
              </div>
            )}

            {processingGateway === 'verifying' && (
              <div style={{ background: 'var(--primary-glow)', border: '1px solid var(--primary)', color: 'var(--primary)', padding: '12px', borderRadius: 'var(--radius-sm)', fontSize: '13px', marginBottom: '20px', textAlign: 'center' }}>
                <i className="bi bi-arrow-repeat spin" style={{ marginRight: '6px', animation: 'spin 1s linear infinite', display: 'inline-block' }} />
                {t('Verifying your payment, please wait...')}
              </div>
            )}

            {processingGateway === 'opay' && (
              <div style={{ background: 'rgba(0, 208, 156, 0.08)', border: '1px solid #00d09c', color: 'var(--text-main)', padding: '12px', borderRadius: 'var(--radius-sm)', fontSize: '13px', marginBottom: '20px', textAlign: 'center' }}>
                <i className="bi bi-arrow-repeat spin" style={{ marginRight: '6px', animation: 'spin 1s linear infinite', display: 'inline-block', color: '#00d09c' }} />
                {t('Taking you to OPay to complete your payment...')}
              </div>
            )}

            {/* Prominent number confirmation — the most common mistake is paying for the wrong number */}
            <div style={{ background: 'rgba(24, 73, 201, 0.07)', border: '2px solid var(--primary)', borderRadius: 'var(--radius-sm)', padding: '16px 20px', marginBottom: '16px', textAlign: 'center' }}>
              <p style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '6px' }}>
                {t('Airtime will be sent to this number')}
              </p>
              <p style={{ fontSize: '26px', fontWeight: '800', color: 'var(--primary)', letterSpacing: '0.05em', marginBottom: '4px', fontFamily: 'monospace' }}>
                {finalPhone}
              </p>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                {rechargeType === 'self' && savedUser ? `${savedUser.fname} ${savedUser.lname}` : `${formData.fname} ${formData.sname}`}
              </p>
            </div>
            <p style={{ fontSize: '12px', color: '#f59e0b', textAlign: 'center', marginBottom: '16px', fontWeight: '600' }}>
              <i className="bi bi-exclamation-triangle-fill" style={{ marginRight: '4px' }} />
              {t('Make sure the number is correct before proceeding with payment')}
            </p>

            <div style={{ background: 'var(--bg-main)', padding: '16px 20px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', marginBottom: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px' }}>
                <span style={{ fontWeight: '700', color: 'var(--text-main)' }}>{t('Amount Due:')}</span>
                <strong style={{ fontSize: '18px', fontWeight: '800', color: 'var(--primary)' }}>
                  ₦{parseInt(formData.amount, 10).toLocaleString()}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <button
                onClick={handlePayWithPaystack}
                disabled={processingGateway !== null || (parseInt(formData.amount, 10) || 0) < PAYSTACK_MIN_NGN}
                style={{
                  padding: '14px',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  background: '#f97316',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '14.5px',
                  cursor: (parseInt(formData.amount, 10) || 0) < PAYSTACK_MIN_NGN ? 'not-allowed' : 'pointer',
                  opacity: (parseInt(formData.amount, 10) || 0) < PAYSTACK_MIN_NGN ? 0.5 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#ea6b0c'}
                onMouseLeave={e => e.currentTarget.style.background = '#f97316'}
              >
                <i className="bi bi-credit-card-fill" /> {t('Pay with Paystack')}
              </button>
              {(parseInt(formData.amount, 10) || 0) < PAYSTACK_MIN_NGN && (
                <span style={{ fontSize: '12px', color: 'var(--text-muted, #6b7280)', marginTop: '-8px', textAlign: 'center' }}>
                  {t('Paystack minimum is ₦100. Use OPay for smaller amounts.')}
                </span>
              )}

              <button
                onClick={handlePayWithOpay}
                disabled={processingGateway !== null}
                style={{
                  padding: '14px',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  background: '#00d09c',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '14.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#00b886'}
                onMouseLeave={e => e.currentTarget.style.background = '#00d09c'}
              >
                <i className="bi bi-wallet2" /> {t('Pay with OPay')}
              </button>
            </div>

            <div style={{ marginTop: '24px', borderTop: '1px solid var(--border-color)', paddingTop: '16px', textAlign: 'center' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                {t('Already paid with OPay?')}
              </p>
              <button
                onClick={handleConfirmOpayPayment}
                disabled={processingGateway !== null}
                style={{
                  background: 'none',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-main)',
                  padding: '8px 24px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'var(--transition)'
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--primary-glow)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.borderColor = 'var(--border-color)'; }}
              >
                {t('✓ I have completed the OPay payment')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Local responsive styling */}
      <style>{`
        .airtime-layout {
          display: grid;
          grid-template-columns: 1fr 2.2fr;
          gap: 40px;
          align-items: stretch;
        }
        .left-panel {
          min-height: 100%;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
        @media (max-width: 1024px) {
          .airtime-layout {
            grid-template-columns: 1fr;
            align-items: flex-start;
          }
        }
      `}</style>
    </div>
  );
}
