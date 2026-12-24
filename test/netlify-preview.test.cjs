const test = require('node:test');
const assert = require('node:assert/strict');
const { createNetlifyPreview } = require('../lib/netlify-preview.cjs');
const { demoPassword } = require('../lib/store.cjs');

test('hosted preview preserves sessions, approvals and scans across invocations', async () => {
  let entry;
  let revision = 0;
  let conflicts = 0;
  const store = {
    async getWithMetadata(key, options) {
      assert.equal(key, 'cyberfest.sqlite');
      assert.equal(options.consistency, 'strong');
      return entry;
    },
    async set(key, blob, options) {
      assert.equal(key, 'cyberfest.sqlite');
      const data = await blob.arrayBuffer();
      if (entry ? options.onlyIfMatch !== entry.etag : !options.onlyIfNew) {
        conflicts++;
        return { modified: false };
      }
      entry = { etag: String(++revision), data };
      return { modified: true };
    }
  };
  const origin = 'https://cyberfest.example';
  const invoke = (path, { body, cookie = '' } = {}) => {
    const request = new Request(`${origin}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(body)
    });
    return createNetlifyPreview(() => store)(request, { ip: '192.0.2.1' });
  };

  const initial = await invoke('/session');
  assert.equal(initial.headers.get('cache-control'), 'no-store');
  assert.equal((await initial.json()).user, null);
  assert.equal(revision, 1);

  async function login(id) {
    const response = await invoke('/login', { body: { id, password: demoPassword } });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict; Secure/);
    return cookie.split(';')[0];
  }
  const [desk, gate] = await Promise.all([login('desk'), login('gate')]);
  assert.ok(conflicts >= 1);
  assert.equal((await (await invoke('/session', { cookie: desk })).json()).user.role, 'desk');
  assert.equal((await (await invoke('/session', { cookie: gate })).json()).user.role, 'gate');

  const team = '/registrations/CF-1042';
  const approval = { body: { verified: true }, cookie: desk };
  const approvals = await Promise.all([invoke(`${team}/confirm`, approval), invoke(`${team}/confirm`, approval)]);
  const outcomes = await Promise.all(approvals.map(response => response.json()));
  assert.deepEqual(outcomes.map(result => result.queued).sort(), [0, 3]);
  const { members } = await (await invoke(team, { cookie: desk })).json();
  const [member] = members;
  const qr = await invoke(`/outbox/${member.mail_id}/qr.svg`, { cookie: desk });
  assert.match(qr.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(await qr.text(), /^<svg\b/);
  const scan = await invoke('/scan', { cookie: gate, body: { code: member.qr_token, scope: 'gate' } });
  assert.equal((await scan.json()).duplicate, false);
  const attendance = await (await invoke('/gate', { cookie: gate })).json();
  assert.ok(attendance.some(row => row.id === member.id));
});
