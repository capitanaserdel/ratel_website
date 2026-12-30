// Separate from the VOS prefix list. A fragment avoids putting a line in portal access logs.
export const lteEnabled = process.env.NEXT_PUBLIC_LTE_RECHARGE === 'true';

export function localNumber(value) {
  return String(value || '').trim().replace(/[\s()-]/g, '').replace(/^\+?234/, '0');
}

export function lteCheckout(phone, amount) {
  const line = localNumber(phone);
  if (!lteEnabled || !/^0206473\d{4}$/.test(line)) return null;
  const params = new URLSearchParams({ line });
  if (/^[1-9]\d{0,6}$/.test(String(amount))) params.set('amount', String(amount));
  return 'https://pay.ratelplus.net.ng/#' + params.toString();
}
