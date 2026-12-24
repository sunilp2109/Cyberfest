const { DatabaseSync } = require('node:sqlite');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

const demoPassword = 'Cyberfest2026!';
const timestamp = () => new Date().toISOString();
const token = () => randomBytes(16).toString('hex');

function hashPassword(password) {
  const salt = token();
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password, saved) {
  const [salt, hash] = saved.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
}

function openStore(path, demo, { singleFile = false } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = ${singleFile ? 'DELETE' : 'WAL'};
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY COLLATE NOCASE, name TEXT NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'desk', 'gate', 'event')),
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, venue TEXT NOT NULL,
      starts_at TEXT NOT NULL, coordinator_id TEXT REFERENCES staff(id)
    );
    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, leader_id INTEGER,
      event_id INTEGER NOT NULL REFERENCES events(id), payment_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
      amount INTEGER NOT NULL CHECK (amount >= 0), registered_at TEXT NOT NULL,
      confirmed_at TEXT, confirmed_by TEXT REFERENCES staff(id),
      FOREIGN KEY (leader_id) REFERENCES participants(id)
    );
    CREATE TABLE IF NOT EXISTS participants (
      id INTEGER PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id), name TEXT NOT NULL,
      email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', qr_token TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS gate_entries (
      participant_id INTEGER PRIMARY KEY REFERENCES participants(id), scanned_at TEXT NOT NULL,
      staff_id TEXT NOT NULL REFERENCES staff(id), card_at TEXT, card_by TEXT REFERENCES staff(id)
    );
    CREATE TABLE IF NOT EXISTS event_entries (
      event_id INTEGER NOT NULL REFERENCES events(id), participant_id INTEGER NOT NULL REFERENCES participants(id),
      scanned_at TEXT NOT NULL, staff_id TEXT NOT NULL REFERENCES staff(id),
      PRIMARY KEY (event_id, participant_id)
    );
    CREATE TABLE IF NOT EXISTS outbox (
      id INTEGER PRIMARY KEY, participant_id INTEGER NOT NULL REFERENCES participants(id),
      kind TEXT NOT NULL CHECK (kind IN ('acknowledgement', 'confirmation')),
      recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, queued_at TEXT NOT NULL,
      UNIQUE (participant_id, kind)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id), expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function approve(team, staffId, date = timestamp()) {
    run('UPDATE teams SET confirmed_at = ?, confirmed_by = ? WHERE id = ?', date, staffId, team.id);
    const members = all('SELECT * FROM participants WHERE team_id = ?', team.id);
    for (const member of members) {
      run('UPDATE participants SET qr_token = ? WHERE id = ?', `CF-${token()}`, member.id);
      run(`INSERT INTO outbox (participant_id, kind, recipient, subject, body, queued_at)
        VALUES (?, 'confirmation', ?, ?, ?, ?)`, member.id, member.email,
      'Your Cyberfest registration is confirmed',
      `Hi ${member.name},\n\nYour Cyberfest registration with ${team.name} is confirmed. We look forward to seeing you!\n\nShow your personal QR code at the gate to check in and collect your ID card. Use the same QR code again when you arrive at your subevent.`, date);
    }
    return members.length;
  }

  if (demo && !one("SELECT 1 FROM metadata WHERE key = 'demo_seeded'")) {
    transaction(() => {
      for (const staff of [['admin', 'Overall Coordinator', 'admin'], ['desk', 'Registration Desk', 'desk'],
        ['gate', 'Gate Staff', 'gate'], ['ananya', 'Ananya Rao', 'event'], ['karthik', 'Karthik Nair', 'event']]) {
        run('INSERT INTO staff (id, name, role, password) VALUES (?, ?, ?, ?)', ...staff, hashPassword(demoPassword));
      }
      for (const event of [['Capture the Flag', 'Lab 01', '10:00', 'ananya'], ['Code Sprint', 'Lab 02', '11:30', 'karthik'],
        ['Cyber Quiz', 'Seminar Hall', '13:00', 'ananya'], ['Digital Forensics', 'Lab 03', '14:30', null]]) {
        run('INSERT INTO events (name, venue, starts_at, coordinator_id) VALUES (?, ?, ?, ?)', ...event);
      }
      const sample = [
        ['Zero Day', 1, 'Aarav Sharma', 'Diya Menon', 'Vivaan Shah'],
        ['Stack Overflowed', 2, 'Riya Patel', 'Arjun Iyer', 'Nisha Rao', 'Aditya Sen'],
        ['Cipher Squad', 1, 'Ishaan Verma', 'Meera Krishnan', 'Dev Joshi'],
        ['Binary Bandits', 3, 'Sneha Kapoor', 'Om Pillai', 'Ira Kumar'],
        ['Packet Pirates', 4, 'Kabir Mehta', 'Sara Das', 'Neil Shah', 'Tara Roy'],
        ['Ctrl Alt Elite', 2, 'Aditi Nair', 'Siddharth Rao', 'Anika Gupta'],
        ['Hash Heroes', 3, 'Rahul Sethi', 'Rohan Jain', 'Asha Iyer'],
        ['Debug Division', 2, 'Priya Sood', 'Veer Kumar', 'Naina Bose'],
        ['Byte Brigade', 1, 'Reyansh Gupta', 'Aarohi Rao', 'Arav Das'],
        ['Kernel Crew', 4, 'Samaira Khan', 'Yash Verma', 'Kunal Gupta'],
        ['Logic Loop', 3, 'Maya Reddy', 'Eshan Nair', 'Aman Sen'],
        ['Root Access', 4, 'Harsh Jain', 'Kiara Shah', 'Dhruv Patel', 'Sia Sharma']
      ];
      sample.forEach(([name, event, ...members], index) => {
        const id = `CF-${1042 - index}`;
        const registeredAt = new Date(Date.now() - (index + 1) * 42 * 60000).toISOString();
        run('INSERT INTO teams (id, name, event_id, payment_id, amount, registered_at) VALUES (?, ?, ?, ?, ?, ?)',
          id, name, event, String(622905814613 - index * 11), members.length * 150, registeredAt);
        members.forEach((member, memberIndex) => {
          const email = `${member.toLowerCase().replaceAll(' ', '.')}@example.com`;
          const { lastInsertRowid } = run('INSERT INTO participants (team_id, name, email, phone) VALUES (?, ?, ?, ?)',
            id, member, email, memberIndex ? '' : `90000000${String(index + 1).padStart(2, '0')}`);
          if (memberIndex === 0) run('UPDATE teams SET leader_id = ? WHERE id = ?', lastInsertRowid, id);
          run(`INSERT INTO outbox (participant_id, kind, recipient, subject, body, queued_at)
            VALUES (?, 'acknowledgement', ?, ?, ?, ?)`, lastInsertRowid, email, 'Thank you for registering for Cyberfest',
          `Hi ${member},\n\nThank you for registering for Cyberfest with ${name}. We'll email your entry QR code once we've verified your payment.`, registeredAt);
        });
        if (![0, 1, 4, 6].includes(index)) {
          approve({ id, name }, 'desk', registeredAt);
          if (index >= 7) {
            const entries = all('SELECT id FROM participants WHERE team_id = ? ORDER BY id LIMIT 2', id);
            entries.forEach(({ id: participantId }, entryIndex) => {
              run('INSERT INTO gate_entries VALUES (?, ?, ?, ?, ?)', participantId, registeredAt, 'gate', entryIndex === 0 ? registeredAt : null, entryIndex === 0 ? 'gate' : null);
              if (entryIndex === 0) run('INSERT INTO event_entries VALUES (?, ?, ?, ?)', event, participantId, registeredAt, 'admin');
            });
          }
        }
      });
      run("INSERT INTO metadata VALUES ('demo_seeded', '1')");
    });
  }

  return { db, one, all, run, transaction, approve };
}

module.exports = { openStore, hashPassword, verifyPassword, token, timestamp, demoPassword };
