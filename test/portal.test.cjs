const test = require('node:test');
const assert = require('node:assert/strict');
const { createPortal } = require('../server.cjs');
const { demoPassword } = require('../lib/store.cjs');
const { registrationWindow, validSchedule } = require('../lib/registration-window.cjs');
const jsQR = require('../vendor/jsQR.js');

test('registration opens two calendar months before and closes seven days before the festival', () => {
  const schedule = { date: '2027-04-30', time: '09:00', timeZone: 'Asia/Kolkata' };
  const on = instant => registrationWindow(schedule, new Date(instant));
  const beforeOpening = on('2027-02-28T03:29:59Z');
  assert.equal(beforeOpening.opens_at, '2027-02-28T09:00');
  assert.equal(beforeOpening.closes_at, '2027-04-23T09:00');
  assert.equal(beforeOpening.status, 'upcoming');
  assert.equal(on('2027-02-28T03:30:00Z').accepting_registrations, true);
  assert.equal(on('2027-04-23T03:29:59Z').status, 'open');
  assert.equal(on('2027-04-23T03:30:00Z').status, 'closed');
  assert.equal(validSchedule('2027-02-29', '09:00', 'Asia/Kolkata'), false);
  assert.equal(validSchedule('2028-02-29', '09:00', 'Asia/Kolkata'), true);
  assert.equal(validSchedule('2028-02-29', '09:00', 'Invalid/Zone'), false);
  const acrossClockChange = registrationWindow({ date: '2027-03-21', time: '02:30', timeZone: 'America/New_York' });
  assert.equal(acrossClockChange.closes_at_utc, '2027-03-14T07:30:00.000Z');
});

test('approvals, individual passes, restricted scans and coordinator setup', async t => {
  const server = createPortal({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function call(path, { body, cookie } = {}) {
    const headers = cookie ? { Cookie: cookie } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body) });
    const value = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
    return { status: response.status, value, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  async function login(id, password = demoPassword) {
    const result = await call('/api/login', { body: { id, password } });
    assert.equal(result.status, 200);
    return result.cookie;
  }

  assert.equal((await call('/api/registrations')).status, 401);
  const [admin, desk, gate, coordinator] = await Promise.all(['admin', 'desk', 'gate', 'ananya'].map(id => login(id)));
  assert.equal((await call('/api/registrations', { cookie: gate })).status, 403);
  assert.equal((await call('/api/outbox', { cookie: coordinator })).status, 403);
  const schedulePath = '/api/registration-window';
  assert.equal((await call(schedulePath)).value.status, 'open');
  const previousFestival = { date: '2020-04-30', time: '09:00', timeZone: 'Asia/Kolkata' };
  assert.equal((await call(schedulePath, { cookie: desk, body: previousFestival })).status, 403);
  assert.equal((await call(schedulePath, { cookie: admin, body: previousFestival })).value.status, 'closed');
  assert.equal((await call(schedulePath)).value.accepting_registrations, false);

  const teamPath = '/api/registrations/CF-1042';
  const pending = (await call(teamPath, { cookie: desk })).value;
  assert.equal(pending.team.confirmed_at, null);
  assert.ok(pending.members.every(member => member.qr_token === null));
  assert.equal((await call(`${teamPath}/confirm`, { cookie: desk, body: {} })).status, 400);
  const confirmation = { cookie: desk, body: { verified: true } };
  const results = await Promise.all([call(`${teamPath}/confirm`, confirmation), call(`${teamPath}/confirm`, confirmation)]);
  assert.deepEqual(results.map(result => result.value.queued).sort(), [0, 3]);
  const approved = (await call(teamPath, { cookie: desk })).value;
  assert.equal(new Set(approved.members.map(member => member.qr_token)).size, 3);
  for (const member of approved.members) {
    const mail = (await call(`/api/outbox/${member.mail_id}`, { cookie: desk })).value;
    assert.equal(mail.recipient, member.email);
    assert.equal(mail.qr_token, member.qr_token);
  }

  const [member] = approved.members;
  const qr = await call(`/api/outbox/${member.mail_id}/qr.svg`, { cookie: desk });
  assert.equal(qr.status, 200);
  const modules = Number(qr.value.match(/viewBox="0 0 (\d+)/)[1]);
  const scale = 6;
  const size = modules * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (const [, x, y] of qr.value.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const offset = ((Number(y) * scale + dy) * size + Number(x) * scale + dx) * 4;
      pixels.fill(0, offset, offset + 3);
    }
  }
  assert.equal(jsQR(pixels, size, size).data, member.qr_token);

  const scan = (cookie, scope, eventId) => call('/api/scan', { cookie, body: { scope, eventId, code: member.qr_token } });
  assert.equal((await scan(desk, 'gate')).status, 403);
  assert.equal((await call(`/api/gate/${member.id}/card`, { cookie: gate, body: {} })).status, 409);
  assert.equal((await scan(gate, 'gate')).value.duplicate, false);
  assert.equal((await scan(gate, 'gate')).value.duplicate, true);
  assert.ok((await call(`/api/gate/${member.id}/card`, { cookie: gate, body: {} })).value.card_at);
  assert.equal((await scan(coordinator, 'event', 2)).status, 403);
  assert.equal((await scan(coordinator, 'event', 3)).status, 409);
  assert.equal((await scan(coordinator, 'event', 1)).value.duplicate, false);
  assert.equal((await scan(coordinator, 'event', 1)).value.duplicate, true);

  const newCoordinator = { login: 'test-coord', name: 'New Coordinator', password: 'Sample password 54321' };
  const details = { name: 'New Subevent', venue: 'Lab 04', time: '15:00', newCoordinator };
  assert.equal((await call('/api/events', { cookie: gate, body: details })).status, 403);
  assert.equal((await call('/api/events/999', { cookie: admin, body: details })).status, 404);
  const created = await call('/api/events', { cookie: admin, body: details });
  assert.equal(created.status, 201);
  const newLogin = await login(newCoordinator.login, newCoordinator.password);
  const assigned = (await call('/api/events', { cookie: newLogin })).value;
  assert.deepEqual(assigned.map(event => event.id), [created.value.id]);
  assert.equal((await call('/api/events/1/attendance', { cookie: newLogin })).status, 403);
  assert.equal((await scan(newLogin, 'event', created.value.id)).status, 409);
  assert.equal((await call('/api/reports', { cookie: newLogin })).status, 403);
  const report = (await call('/api/reports', { cookie: admin })).value;
  assert.ok(report.gate.some(row => row.id === member.id && row.card_at));
  assert.ok(report.event.some(row => row.id === member.id && row.event_id === 1));
});
