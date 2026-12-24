const http = require('node:http');
const { readFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { openStore, hashPassword, verifyPassword, token, timestamp, demoPassword } = require('./lib/store.cjs');
const { validSchedule, sampleSchedule, registrationWindow } = require('./lib/registration-window.cjs');
const QRCode = require('./vendor/QRCode');
const qrLevel = require('./vendor/QRCode/QRErrorCorrectLevel');

const root = __dirname;
const roleLabels = { admin: 'Overall coordinator', desk: 'Registration desk', gate: 'Gate staff', event: 'Subevent coordinator' };
const dummyHash = hashPassword(token());
const qrPattern = /^CF-[a-f0-9]{32}$/;
const routes = {
  '/': ['public/index.html', 'text/html'], '/app.js': ['public/app.js', 'text/javascript'],
  '/styles.css': ['public/styles.css', 'text/css'], '/jsQR.js': ['vendor/jsQR.js', 'text/javascript'],
  '/favicon.svg': ['public/favicon.svg', 'image/svg+xml']
};

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function send(res, status, data, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
  res.end(type === 'application/json' ? JSON.stringify(data) : data);
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError(415, 'Use a JSON request.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) throw new RequestError(413, 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw new RequestError(400, 'The request body is invalid.'); }
}

function requireRole(user, ...roles) {
  if (!roles.includes(user.role)) throw new RequestError(403, 'Your staff role cannot perform this action.');
}

function field(body, key, label, max, min = 1) {
  const value = typeof body[key] === 'string' ? body[key].trim() : '';
  if (value.length < min || value.length > max) throw new RequestError(400, `Enter a valid ${label}.`);
  return value;
}

function qrSvg(code) {
  const qr = new QRCode(4, qrLevel.M);
  qr.addData(code);
  qr.make();
  const size = qr.getModuleCount() + 8;
  const path = qr.modules.flatMap((row, y) => row.map((dark, x) => dark ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="410" height="410" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${path}"/></svg>`;
}

function createPortalHandler({ dbPath = resolve(root, 'data/cyberfest.sqlite'), demo = true, adminPassword = '', secureCookie = false,
  singleFile = false, failedLogins = new Map(), serveStatic = true } = {}) {
  const { db, one, all, run, transaction, approve } = openStore(dbPath, demo, { singleFile });
  if (!demo) {
    if (one("SELECT 1 FROM metadata WHERE key = 'demo_seeded'")) throw new Error('Use a fresh database when disabling demo mode.');
    if (!one("SELECT 1 FROM staff WHERE role = 'admin'")) {
      if (adminPassword.length < 10) throw new Error('Set CYBERFEST_ADMIN_PASSWORD to initialize an admin account.');
      run("INSERT INTO staff (id, name, password, role) VALUES ('admin', 'Overall Coordinator', ?, 'admin')", hashPassword(adminPassword));
    }
  }
  if (demo) run("INSERT OR IGNORE INTO metadata (key, value) VALUES ('festival_schedule', ?)", JSON.stringify(sampleSchedule()));
  function currentWindow() {
    const entry = one("SELECT value FROM metadata WHERE key = 'festival_schedule'");
    return registrationWindow(entry ? JSON.parse(entry.value) : null);
  }
  const sessionDuration = 12 * 60 * 60;
  const setCookie = (res, value, age) => res.setHeader('Set-Cookie', `cyberfest_session=${value}; Max-Age=${age}; Path=/; HttpOnly; SameSite=Strict${secureCookie ? '; Secure' : ''}`);

  function eventList(user) {
    const parameters = user.role === 'event' ? [user.id] : [];
    return all(`SELECT e.id, e.name, e.venue, e.starts_at, e.coordinator_id, s.name AS coordinator,
      (SELECT COUNT(*) FROM teams WHERE event_id = e.id) AS teams,
      (SELECT COUNT(*) FROM participants p JOIN teams t ON t.id = p.team_id WHERE t.event_id = e.id AND t.confirmed_at IS NOT NULL) AS confirmed,
      (SELECT COUNT(*) FROM event_entries WHERE event_id = e.id) AS attendance
      FROM events e LEFT JOIN staff s ON e.coordinator_id = s.id
      ${parameters.length ? 'WHERE e.coordinator_id = ?' : ''} ORDER BY e.starts_at, e.name`, ...parameters);
  }

  function registrations() {
    return all(`SELECT t.*, e.name AS event, p.name AS leader, p.email AS leader_email,
      (SELECT COUNT(*) FROM participants WHERE team_id = t.id) AS members
      FROM teams t JOIN events e ON e.id = t.event_id LEFT JOIN participants p ON p.id = t.leader_id
      ORDER BY t.registered_at DESC, t.id DESC`);
  }

  function attendance(scope, eventId) {
    const gate = scope === 'gate';
    const table = gate ? 'gate_entries' : 'event_entries';
    return all(`SELECT p.id, p.name, t.name AS team, e.name AS event, e.id AS event_id, a.scanned_at,
      ${gate ? 'a.card_at,' : ''} s.name AS scanned_by
      FROM ${table} a JOIN participants p ON p.id = a.participant_id JOIN teams t ON t.id = p.team_id
      JOIN events e ON e.id = t.event_id JOIN staff s ON s.id = a.staff_id
      ${eventId ? 'WHERE a.event_id = ?' : ''} ORDER BY a.scanned_at DESC, p.name`, ...(eventId ? [eventId] : []));
  }

  function eventAccess(user, eventId) {
    requireRole(user, 'admin', 'event');
    const event = one('SELECT * FROM events WHERE id = ?', eventId);
    if (!event) throw new RequestError(404, 'Choose an available subevent.');
    if (user.role === 'event' && event.coordinator_id !== user.id) throw new RequestError(403, 'This subevent is outside your assignment.');
    return event;
  }

  function recordScan(user, body) {
    const gate = body.scope === 'gate';
    if (!gate && body.scope !== 'event') throw new RequestError(400, 'Choose an attendance type.');
    const event = gate ? null : eventAccess(user, Number(body.eventId));
    if (gate) requireRole(user, 'admin', 'gate');
    const code = field(body, 'code', 'participant code', 100);
    if (!qrPattern.test(code)) throw new RequestError(400, 'This QR code is not a Cyberfest participant pass.');
    return transaction(() => {
      const member = one(`SELECT p.id, p.name, t.name AS team, t.event_id, e.name AS event FROM participants p
        JOIN teams t ON t.id = p.team_id JOIN events e ON e.id = t.event_id
        WHERE p.qr_token = ? AND t.confirmed_at IS NOT NULL`, code);
      if (!member) throw new RequestError(404, 'No confirmed participant matches this QR code.');
      if (!gate && member.event_id !== event.id) throw new RequestError(409, 'This participant is registered for a different subevent.');
      const date = timestamp();
      const result = gate
        ? run('INSERT INTO gate_entries (participant_id, scanned_at, staff_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', member.id, date, user.id)
        : run('INSERT INTO event_entries VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', event.id, member.id, date, user.id);
      const entry = gate ? one('SELECT scanned_at, card_at FROM gate_entries WHERE participant_id = ?', member.id)
        : one('SELECT scanned_at FROM event_entries WHERE event_id = ? AND participant_id = ?', event.id, member.id);
      return { ...member, ...entry, duplicate: result.changes === 0 };
    });
  }

  function createStaff(body) {
    const id = field(body, 'login', 'staff ID', 32, 3).toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]+$/.test(id)) throw new RequestError(400, 'Use letters, numbers, periods, underscores or hyphens in the staff ID.');
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.trim().length < 10 || password.length > 128) throw new RequestError(400, 'Use a password between 10 and 128 characters.');
    const name = field(body, 'name', 'staff name', 80);
    if (!['desk', 'gate', 'event'].includes(body.role)) throw new RequestError(400, 'Choose a staff role.');
    if (one('SELECT 1 FROM staff WHERE id = ?', id)) throw new RequestError(409, 'This staff ID is already in use.');
    run('INSERT INTO staff (id, name, password, role) VALUES (?, ?, ?, ?)', id, name, hashPassword(password), body.role);
    return { id };
  }

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' blob:; form-action 'self'");
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const method = req.method;
    if (serveStatic && method === 'GET' && Object.hasOwn(routes, path)) {
      const [file, type] = routes[path];
      return send(res, 200, readFileSync(join(root, file), 'utf8'), type);
    }
    if (method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new RequestError(403, 'This request must come from the portal.');
    const sid = req.headers.cookie?.match(/(?:^|;\s*)cyberfest_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const user = sid && one(`SELECT s.id, s.name, s.role FROM sessions x JOIN staff s ON x.staff_id = s.id
      WHERE x.id = ? AND x.expires_at > ? AND s.active = 1`, sid, Date.now());

    if (method === 'GET' && path === '/api/session') return send(res, 200, { user: user || null, demo, roles: roleLabels });
    if (method === 'GET' && path === '/api/registration-window') return send(res, 200, currentWindow());
    if (method === 'POST' && path === '/api/login') {
      const client = req.socket.remoteAddress;
      const now = Date.now();
      for (const [address, attempt] of failedLogins) if (now >= attempt.until) failedLogins.delete(address);
      const attempt = failedLogins.get(client) || { count: 0, until: now + 15 * 60000 };
      if (attempt.count >= 12) throw new RequestError(429, 'Too many sign-in attempts. Try again in 15 minutes.');
      const body = await readBody(req);
      const id = field(body, 'id', 'staff ID', 32);
      const password = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';
      const staff = one('SELECT * FROM staff WHERE id = ? AND active = 1', id);
      if (!verifyPassword(password, staff?.password || dummyHash) || !staff) {
        failedLogins.set(client, { ...attempt, count: attempt.count + 1 });
        throw new RequestError(401, 'The staff ID or password is incorrect.');
      }
      failedLogins.delete(client);
      if (sid) run('DELETE FROM sessions WHERE id = ?', sid);
      run('DELETE FROM sessions WHERE expires_at <= ?', now);
      const session = token() + token();
      run('INSERT INTO sessions VALUES (?, ?, ?)', session, staff.id, now + sessionDuration * 1000);
      setCookie(res, session, sessionDuration);
      return send(res, 200, { user: { id: staff.id, name: staff.name, role: staff.role } });
    }
    if (!user) throw new RequestError(401, 'Sign in to continue.');
    if (method === 'POST' && path === '/api/logout') {
      run('DELETE FROM sessions WHERE id = ?', sid);
      setCookie(res, '', 0);
      return send(res, 200, { ok: true });
    }
    if (method === 'POST' && path === '/api/registration-window') {
      requireRole(user, 'admin');
      const body = await readBody(req);
      const date = field(body, 'date', 'festival start date', 10);
      const time = field(body, 'time', 'festival start time', 5);
      const timeZone = field(body, 'timeZone', 'time zone', 80);
      if (!validSchedule(date, time, timeZone)) throw new RequestError(400, 'Enter a valid date, start time and time zone such as Asia/Kolkata.');
      run("INSERT INTO metadata (key, value) VALUES ('festival_schedule', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify({ date, time, timeZone }));
      return send(res, 200, currentWindow());
    }

    if (method === 'GET' && path === '/api/dashboard') {
      requireRole(user, 'admin');
      const teams = registrations();
      const events = eventList(user);
      const stats = {
        teams: teams.length, people: teams.reduce((sum, team) => sum + team.members, 0),
        pending: teams.filter(team => !team.confirmed_at).length,
        gate: one('SELECT COUNT(*) AS count FROM gate_entries').count,
        cards: one('SELECT COUNT(*) AS count FROM gate_entries WHERE card_at IS NOT NULL').count,
        confirmed: events.reduce((sum, event) => sum + event.confirmed, 0),
        eventEntries: events.reduce((sum, event) => sum + event.attendance, 0)
      };
      return send(res, 200, { teams: teams.slice(0, 5), events, stats, registrationWindow: currentWindow() });
    }
    if (method === 'GET' && path === '/api/registrations') {
      requireRole(user, 'admin', 'desk');
      return send(res, 200, registrations());
    }
    const teamRoute = path.match(/^\/api\/registrations\/([\w-]+)(\/confirm)?$/);
    if (teamRoute) {
      requireRole(user, 'admin', 'desk');
      const [ , id, confirm ] = teamRoute;
      if (method === 'GET' && !confirm) {
        const team = one(`SELECT t.*, e.name AS event FROM teams t JOIN events e ON e.id = t.event_id WHERE t.id = ?`, id);
        if (!team) throw new RequestError(404, 'Registration not found.');
        const members = all(`SELECT id, name, email, phone, qr_token,
          (SELECT id FROM outbox WHERE participant_id = participants.id AND kind = 'confirmation') AS mail_id
          FROM participants WHERE team_id = ? ORDER BY id`, id);
        return send(res, 200, { team, members });
      }
      if (method === 'POST' && confirm) {
        const body = await readBody(req);
        if (body.verified !== true) throw new RequestError(400, 'Verify the payment before confirming.');
        const result = transaction(() => {
          const team = one('SELECT * FROM teams WHERE id = ?', id);
          if (!team) throw new RequestError(404, 'Registration not found.');
          if (team.confirmed_at) return { alreadyConfirmed: true, queued: 0 };
          const members = all('SELECT email FROM participants WHERE team_id = ?', id);
          if (!team.leader_id || !members.length || members.some(({ email }) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
            throw new RequestError(409, 'Add a team leader and valid email addresses for all members in the registration database first.');
          }
          return { alreadyConfirmed: false, queued: approve(team, user.id) };
        });
        return send(res, 200, result);
      }
    }
    if (method === 'GET' && path === '/api/events') return send(res, 200, eventList(user));
    const eventRoute = path.match(/^\/api\/events(?:\/(\d+))?$/);
    if (method === 'POST' && eventRoute) {
      requireRole(user, 'admin');
      const id = eventRoute[1] ? Number(eventRoute[1]) : null;
      const body = await readBody(req);
      const name = field(body, 'name', 'subevent name', 80);
      const venue = field(body, 'venue', 'venue', 80);
      const time = field(body, 'time', 'start time', 5);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new RequestError(400, 'Enter a valid start time.');
      const result = transaction(() => {
        let coordinator = typeof body.coordinator === 'string' && body.coordinator ? body.coordinator : null;
        if (one('SELECT 1 FROM events WHERE name = ? AND id <> ?', name, id || 0)) throw new RequestError(409, 'A subevent with this name already exists.');
        if (body.newCoordinator) {
          coordinator = createStaff({ ...body.newCoordinator, role: 'event' }).id;
        } else if (coordinator && !one("SELECT 1 FROM staff WHERE id = ? AND role = 'event' AND active = 1", coordinator)) {
          throw new RequestError(400, 'Choose an active subevent coordinator.');
        }
        const saved = id ? run('UPDATE events SET name = ?, venue = ?, starts_at = ?, coordinator_id = ? WHERE id = ?', name, venue, time, coordinator, id)
          : run('INSERT INTO events (name, venue, starts_at, coordinator_id) VALUES (?, ?, ?, ?)', name, venue, time, coordinator);
        if (!saved.changes) throw new RequestError(404, 'Subevent not found.');
        return saved;
      });
      return send(res, id ? 200 : 201, { id: id || result.lastInsertRowid });
    }
    if (path === '/api/staff') {
      requireRole(user, 'admin');
      if (method === 'GET') return send(res, 200, all(`SELECT s.id, s.name, s.role, s.active,
        (SELECT COUNT(*) FROM events WHERE coordinator_id = s.id) AS assignments FROM staff s ORDER BY s.role, s.name`));
      if (method === 'POST') return send(res, 201, createStaff(await readBody(req)));
    }
    if (method === 'POST' && path === '/api/scan') return send(res, 200, recordScan(user, await readBody(req)));
    if (method === 'GET' && path === '/api/gate') {
      requireRole(user, 'admin', 'gate');
      return send(res, 200, attendance('gate'));
    }
    const cardMatch = path.match(/^\/api\/gate\/(\d+)\/card$/);
    if (method === 'POST' && cardMatch) {
      requireRole(user, 'admin', 'gate');
      const id = Number(cardMatch[1]);
      const date = timestamp();
      const result = run('UPDATE gate_entries SET card_at = ?, card_by = ? WHERE participant_id = ? AND card_at IS NULL', date, user.id, id);
      const entry = one('SELECT card_at FROM gate_entries WHERE participant_id = ?', id);
      if (!entry) throw new RequestError(409, 'Scan this participant at the gate before recording ID-card handover.');
      return send(res, 200, { card_at: entry.card_at, duplicate: result.changes === 0 });
    }
    const eventAttendance = path.match(/^\/api\/events\/(\d+)\/attendance$/);
    if (method === 'GET' && eventAttendance) {
      const event = eventAccess(user, Number(eventAttendance[1]));
      return send(res, 200, attendance('event', event.id));
    }
    if (method === 'GET' && path === '/api/outbox') {
      requireRole(user, 'admin', 'desk');
      return send(res, 200, all(`SELECT o.id, o.kind, o.recipient, o.subject, o.queued_at, p.name, t.name AS team
        FROM outbox o JOIN participants p ON p.id = o.participant_id JOIN teams t ON t.id = p.team_id ORDER BY o.id DESC`));
    }
    const messageMatch = path.match(/^\/api\/outbox\/(\d+)(\/qr\.svg)?$/);
    if (method === 'GET' && messageMatch) {
      requireRole(user, 'admin', 'desk');
      const message = one(`SELECT o.*, p.name, CASE WHEN o.kind = 'confirmation' THEN p.qr_token END AS qr_token
        FROM outbox o JOIN participants p ON p.id = o.participant_id WHERE o.id = ?`, Number(messageMatch[1]));
      if (!message) throw new RequestError(404, 'Email not found.');
      if (!messageMatch[2]) return send(res, 200, message);
      if (!message.qr_token) throw new RequestError(404, 'This email has no QR code.');
      return send(res, 200, qrSvg(message.qr_token), 'image/svg+xml');
    }
    if (method === 'GET' && path === '/api/reports') {
      requireRole(user, 'admin');
      return send(res, 200, { events: eventList(user), gate: attendance('gate'), event: attendance('event') });
    }
    throw new RequestError(404, 'Page not found.');
  }

  async function respond(req, res) {
    try { await handle(req, res); }
    catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
    }
  }
  return { respond, close: () => db.close() };
}

function createPortal(options) {
  const { respond, close } = createPortalHandler(options);
  const server = http.createServer(respond);
  server.on('close', close);
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const demo = process.env.CYBERFEST_DEMO !== '0';
  const dbPath = process.env.CYBERFEST_DB ? resolve(process.env.CYBERFEST_DB) : resolve(root, 'data/cyberfest.sqlite');
  createPortal({ dbPath, demo, adminPassword: process.env.CYBERFEST_ADMIN_PASSWORD, secureCookie: process.env.CYBERFEST_SECURE_COOKIE === '1' }).listen(port, host, () => {
    console.log(`Cyberfest portal running at http://${host}:${port}`);
    if (demo) console.log(`Demo sign-in: admin / ${demoPassword}`);
  });
}

module.exports = { createPortal, createPortalHandler, qrSvg };
