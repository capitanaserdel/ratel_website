import assert from 'node:assert/strict';
import test from 'node:test';

test('LTE handoff is opt-in and never covers VOS numbers', async () => {
  delete process.env.NEXT_PUBLIC_LTE_RECHARGE;
  const disabled = await import('../src/lib/lteRecharge.mjs?off');
  assert.equal(disabled.lteCheckout('02064739001', 500), null);
  process.env.NEXT_PUBLIC_LTE_RECHARGE = 'true';
  const { lteCheckout } = await import('../src/lib/lteRecharge.mjs?on');
  for (const raw of ['+234 206 473 9001', '2342064739001', '02064739001']) {
    assert.equal(lteCheckout(raw, 500), 'https://pay.ratelplus.net.ng/#line=02064739001&amount=500');
  }
  for (const raw of ['02064700000', '02097010000', '02097109999', '0206473000', '020647300001', 'invalid']) {
    assert.equal(lteCheckout(raw, 500), null);
  }
  assert.equal(lteCheckout('02064730000', '500&other=1'), 'https://pay.ratelplus.net.ng/#line=02064730000');
  assert.equal(lteCheckout('02064739999'), 'https://pay.ratelplus.net.ng/#line=02064739999');
});
