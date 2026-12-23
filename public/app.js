const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');

const glyphs = {
  bolt: 'M13 2 4.5 13h7L11 22l8.5-11h-7z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  group: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  scan: 'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4m0-4h16',
  ticket: 'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zm11 1v2m0 3v2m0 3v2',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3-2v4m8-4v4M3 10h18',
  mail: 'M3 5h18v14H3zm0 1 9 7 9-7',
  report: 'M4 3v17h17M9 16v-4m5 4V8m5 8V5',
  shield: 'M12 22c5-2 8-5.5 8-10.5V5l-8-3-8 3v6.5C4 16.5 7 20 12 22Zm-3-10 2 2 4-4',
  arrow: 'M4 12h15m-6-6 6 6-6 6', chevron: 'm9 5 7 7-7 7', down: 'm6 9 6 6 6-6',
  check: 'm5 12 4 4L19 6', clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v5l3 2',
  plus: 'M12 5v14M5 12h14', close: 'm6 6 12 12M18 6 6 18',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 6 6',
  logout: 'M10 4H4v16h6m5-12 4 4-4 4m-6-4h10', menu: 'M4 6h16M4 12h16M4 18h16',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zm13 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  card: 'M3 5h18v14H3zM6 9h4v4H6zm8 0h4m-4 4h4m-12 3h4',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
  download: 'M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4',
  pin: 'M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  edit: 'm14 6 4 4M4 20l4-1 12-12-4-4L4 15z',
  inbox: 'M4 4h16l2 9v7H2v-7zm-2 9h6l2 3h4l2-3h6',
  chart: 'M4 20h16M7 16v-5m5 5V5m5 11V8',
  qrcode: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h3v3h-3zm4 4h3v3h-3zm1-5h2v3m-7 3v2',
  eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'
};
const icon = (name, size = 19) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
const brand = `<span class="brand-icon">${icon('bolt', 24)}</span><span><strong>Cyberfest<span>.</span></strong><small>ADMIN PORTAL</small></span>`;
const pageInfo = {
  overview: ['Overview', 'grid', 'admin'], registrations: ['Registrations', 'group', 'admin', 'desk'],
  gate: ['Gate entry', 'scan', 'admin', 'gate'], attendance: ['Event attendance', 'ticket', 'admin', 'event'],
  events: ['Subevents', 'calendar', 'admin'], staff: ['Staff access', 'shield', 'admin'],
  outbox: ['Email outbox', 'mail', 'admin', 'desk'], reports: ['Reports', 'report', 'admin']
};
const groups = [ ['WORKSPACE', 'overview', 'registrations', 'gate', 'attendance'], ['MANAGEMENT', 'events', 'staff', 'outbox', 'reports'] ];
const roleHome = { admin: 'overview', desk: 'registrations', gate: 'gate', event: 'attendance' };
const labels = { admin: 'Overall coordinator', desk: 'Registration desk', gate: 'Gate staff', event: 'Subevent coordinator' };
const teamsColors = ['purple', 'blue', 'green', 'orange', 'pink'];
const state = { user: null, demo: false, page: '', menu: false, eventId: null, filter: 'all', query: '', listPage: 0 };
let renderSequence = 0;
let stream;
let cameraFrame;
let cameraGeneration = 0;
let toastTimer;

const safe = (value = '') => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const initials = name => safe(name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase());
const money = amount => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
const shortDate = value => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
const timeLabel = value => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(`2000-01-01T${value}:00`));
const scheduleLabel = value => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`${value}Z`));
const longDate = () => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
const plural = (number, term) => `${number} ${term}${number === 1 ? '' : 's'}`;
const status = confirmed => `<span class="status ${confirmed ? 'success' : 'pending'}"><i></i>${confirmed ? 'Confirmed' : 'Pending'}</span>`;
const btn = (text, glyph, attrs = '', style = 'secondary') => `<button class="button ${style}" ${attrs}>${glyph ? icon(glyph, 17) : ''}${text}</button>`;
const empty = (title, description, glyph = 'inbox') => `<div class="empty"><span class="icon-tile purple">${icon(glyph, 22)}</span><strong>${title}</strong><p>${description}</p></div>`;
const search = placeholder => `<label class="searchbox">${icon('search', 17)}<input id="search" type="search" autocomplete="off" aria-label="${placeholder}" placeholder="${placeholder}" value="${safe(state.query)}"></label>`;

async function api(path, body) {
  const response = await fetch(`/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && state.user && path !== '/login') {
      state.user = null;
      stopCamera();
      dialog.close();
      loginView();
    }
    throw new Error(data.error);
  }
  return data;
}

function notify(message, glyph = 'check') {
  toast.innerHTML = `${icon(glyph, 18)}<span>${safe(message)}</span>`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3800);
}

function showError(container, error) {
  const target = container.querySelector('.form-error');
  target.hidden = false;
  target.textContent = error.message;
}

function bindForm(form, action) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    const errorArea = form.querySelector('.form-error');
    if (errorArea) errorArea.hidden = true;
    try { await action(Object.fromEntries(new FormData(form))); }
    catch (error) { showError(form, error); }
    finally { button.disabled = false; }
  });
}

function loginView() {
  app.innerHTML = `<div class="login-screen"><aside class="login-art"><a class="brand" href="/">${brand}</a>
    <div class="login-art-copy"><div class="art-mark">${icon('bolt', 62)}</div><h1>Cyberfest<br>operations</h1><p>Manage registrations, entry and subevent attendance.</p></div></aside>
    <main class="login-main"><div class="login-form-wrap"><span class="icon-tile purple">${icon('shield', 23)}</span>
    <h2>Staff sign-in</h2><p>Enter the ID and password issued by the overall coordinator.</p>
    <form id="login-form" class="form"><label>Staff ID<input name="id" placeholder="Enter staff ID" autocomplete="username" maxlength="32" required></label>
    <label>Password<input name="password" type="password" placeholder="Enter password" autocomplete="current-password" maxlength="128" required></label>
    <p class="form-error" role="alert" hidden></p>${btn('Sign in', 'arrow', 'type="submit"', 'primary')}</form>
    ${state.demo ? `<div class="login-demo"><div class="demo-label"><i></i> Sample workspace</div><div class="demo-options">
    ${[['admin', 'Overall coordinator'], ['desk', 'Registration desk'], ['gate', 'Gate staff'], ['ananya', 'Subevent coordinator']].map(([id, title]) => btn(title, '', `type="button" data-demo="${id}"`)).join('')}</div></div>` : ''}
    </div></main></div>`;
  const form = document.querySelector('#login-form');
  bindForm(form, async fields => {
    const data = await api('/login', fields);
    state.user = data.user;
    state.eventId = null;
    navigate(roleHome[state.user.role]);
  });
  app.querySelectorAll('[data-demo]').forEach(button => button.onclick = () => {
    form.elements.id.value = button.dataset.demo;
    form.elements.password.value = 'Cyberfest2026!';
    form.requestSubmit();
  });
}

function available(page) { return pageInfo[page]?.slice(2).includes(state.user.role); }

function layout() {
  const role = labels[state.user.role];
  app.innerHTML = `<div class="shell">
    <div class="scrim ${state.menu ? 'visible' : ''}" data-action="menu"></div>
    <aside class="sidebar ${state.menu ? 'open' : ''}"><a class="brand" href="#${roleHome[state.user.role]}" data-nav="${roleHome[state.user.role]}">${brand}</a>
    <nav aria-label="Portal navigation">${groups.map(([group, ...pages]) => {
      const allowed = pages.filter(available);
      return allowed.length ? `<div class="nav-group"><div class="nav-title">${group}</div>${allowed.map(page => {
        const [label, glyph] = pageInfo[page];
        const active = page === state.page;
        return `<a href="#${page}" class="nav-link ${active ? 'active' : ''}" data-nav="${page}" ${active ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span>${active ? '<i></i>' : ''}</a>`;
      }).join('')}</div>` : '';
    }).join('')}</nav>
    <div class="sidebar-bottom">${state.demo ? `<div class="workspace"><i></i><span>Sample workspace</span></div>` : ''}
    <div class="profile"><span class="avatar">${initials(state.user.name)}</span><span class="profile-text"><strong>${safe(state.user.name)}</strong><small>${role}</small></span>
    <button class="icon-button logout" data-action="logout" aria-label="Sign out" title="Sign out">${icon('logout', 18)}</button></div></div></aside>
    <div class="layout-main"><header class="topbar"><div class="breadcrumb"><button class="icon-button mobile-menu" data-action="menu" aria-label="Toggle navigation">${icon('menu')}</button>
    <span class="crumb-root">Event operations</span>${icon('chevron', 13)}<strong>${pageInfo[state.page][0]}</strong></div>
    <span class="today">${icon('calendar', 16)}${longDate()}</span></header><main id="main" tabindex="-1"></main></div></div>`;
}

function navigate(page) {
  if (!state.user) return;
  stopCamera();
  if (dialog.open) dialog.close();
  const next = available(page) ? page : roleHome[state.user.role];
  if (state.page !== next) Object.assign(state, { query: '', filter: 'all', listPage: 0 });
  state.page = next;
  state.menu = false;
  if (location.hash !== `#${next}`) history.pushState(null, '', `#${next}`);
  document.title = `${pageInfo[next][0]} · Cyberfest Admin`;
  layout();
  renderPage();
}

const heading = (title, subtitle, actions = '') => `<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>${actions}</div>`;
const panelHead = (title, subtitle, actions = '') => `<div class="panel-head"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>${actions}</div>`;
const table = (columns, rows) => `<div class="table-scroll"><table><thead><tr>${columns.map(column => `<th scope="col">${column}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;

function registrationTable(teams, overview = false) {
  if (!teams.length) return empty('No registrations found', 'Try a different search or status.');
  const cols = overview ? ['Team', 'Subevent', 'Payment', '<span class="sr-only">Details</span>']
    : ['Team', 'Subevent', 'Members', 'Payment reference', 'Registered', 'Payment', '<span class="sr-only">Details</span>'];
  return table(cols, teams.map((team, index) => `<tr>
    <td><div class="identity"><span class="avatar ${teamsColors[index % teamsColors.length]}">${initials(team.name)}</span>
    <div><button class="text-button strong" data-team="${safe(team.id)}">${safe(team.name)}</button><small>${safe(team.id)}${overview ? '' : ` · ${safe(team.leader)}`}</small></div></div></td>
    <td>${safe(team.event)}</td>${overview ? '' : `<td>${team.members}</td><td class="mono">${safe(team.payment_id)}</td><td>${shortDate(team.registered_at)}</td>`}
    <td>${status(team.confirmed_at)}</td><td class="row-action"><button class="icon-button" aria-label="View ${safe(team.name)}" data-team="${safe(team.id)}">${icon('chevron', 17)}</button></td></tr>`).join(''));
}

function metric(label, figure, sub, glyph, color) {
  return `<div class="metric"><div class="metric-top"><span>${label}</span><span class="icon-tile ${color}">${icon(glyph, 19)}</span></div><strong>${figure}</strong><small>${sub}</small></div>`;
}

function schedulePanel(schedule) {
  const statuses = { upcoming: 'Upcoming', open: 'Open', closed: 'Closed' };
  const scheduled = Boolean(schedule.event_starts_at);
  const action = `<button class="text-button link" data-action="schedule">${icon(scheduled ? 'edit' : 'plus', 15)}${scheduled ? 'Edit schedule' : 'Set schedule'}</button>`;
  return `<section class="panel schedule-panel">${panelHead('Registration window', '', action)}
    ${scheduled ? `<div class="schedule-content"><span class="status ${schedule.accepting_registrations ? 'success' : 'pending'}"><i></i>${statuses[schedule.status]}</span>
    <dl><div><dt>Opens</dt><dd>${scheduleLabel(schedule.opens_at)}</dd></div><div><dt>Closes</dt><dd>${scheduleLabel(schedule.closes_at)}</dd></div>
    <div><dt>Festival starts</dt><dd>${scheduleLabel(schedule.event_starts_at)}</dd></div></dl><small>${safe(schedule.time_zone)}</small></div>`
    : '<p class="schedule-content">Set the festival start date and time to calculate the registration window.</p>'}</section>`;
}

function overview(data) {
  const { stats, teams, events } = data;
  const step = (number, label, value, color, glyph, page) => `<button class="workflow-row" data-nav="${page}"><span class="icon-tile ${color}">${icon(glyph, 18)}</span><span><small>STEP ${number}</small><strong>${label}</strong><span>${value}</span></span>${icon('chevron', 16)}</button>`;
  return `<section class="hero"><div class="hero-art" aria-hidden="true"><div></div><div></div><div></div><span>${icon('bolt', 70)}</span></div>
    <div class="hero-copy"><div class="hero-kicker"><i></i> COORDINATOR DASHBOARD</div><h1>Event overview</h1><p>Manage payments, gate entry and subevent attendance.</p></div>
    <button class="button hero-button" data-nav="registrations" data-filter="pending">Review payments ${icon('arrow', 18)}</button></section>
    <section class="metrics" aria-label="Event totals">
    ${metric('Registered teams', stats.teams, `${plural(stats.people, 'participant')} across all teams`, 'group', 'purple')}
    ${metric('Pending payments', stats.pending, 'Teams awaiting verification', 'clock', 'orange')}
    ${metric('Gate check-ins', stats.gate, `${stats.cards} ID cards handed over`, 'scan', 'green')}
    ${metric('Subevent attendance', stats.eventEntries, `${events.length} scheduled subevents`, 'ticket', 'blue')}
    </section><div class="dashboard-grid"><section class="panel recent-panel">${panelHead('Recent registrations', 'Latest teams from the registration database.', `<button class="text-button link" data-nav="registrations">View all ${icon('arrow', 15)}</button>`)}
    ${registrationTable(teams, true)}</section>
    <div class="dashboard-side"><section class="panel workflow">${panelHead('Event workflow', 'Follow a registration through event day.')}
    <div class="workflow-list">${step(1, 'Verify payments', `${stats.pending} teams awaiting review`, 'orange', 'clock', 'registrations')}
    ${step(2, 'Scan at the gate', `${stats.gate} participants checked in`, 'green', 'scan', 'gate')}
    ${step(3, 'Record subevent attendance', `${stats.eventEntries} attendance scans recorded`, 'blue', 'ticket', 'attendance')}</div></section>${schedulePanel(data.registrationWindow)}</div></div>`;
}

async function scheduleForm() {
  const schedule = await api('/registration-window');
  const [date, time] = schedule.event_starts_at?.split('T') ?? [];
  modal('Registration schedule', `<div class="dialog-content"><form class="form" id="schedule-form">
    <p class="schedule-explanation">Registration opens two calendar months before the festival starts and closes seven days before it starts.</p>
    <div class="form-row"><label>Festival start date<input name="date" type="date" required value="${safe(date)}"></label>
    <label>Festival start time<input name="time" type="time" required value="${safe(time)}"></label></div>
    <label>Time zone<input name="timeZone" required maxlength="80" value="${safe(schedule.time_zone)}"><small>Use a time zone name such as Asia/Kolkata.</small></label>
    <p class="form-error" role="alert" hidden></p><div class="form-actions">${btn('Cancel', '', 'type="button" data-close')}${btn('Save schedule', 'check', 'type="submit"', 'primary')}</div></form></div>`);
  bindForm(dialog.querySelector('#schedule-form'), async fields => {
    await api('/registration-window', fields);
    dialog.close();
    notify('Registration schedule saved.');
    await renderPage();
  });
}

function registrationPage(teams) {
  return `${heading('Registrations', 'Review website registrations, team details and payment references.')}
    <section class="panel"><div class="list-tools"><div class="tabs" aria-label="Payment status">
    ${[['all', 'All teams', teams.length], ['pending', 'Pending', teams.filter(team => !team.confirmed_at).length], ['confirmed', 'Confirmed', teams.filter(team => team.confirmed_at).length]].map(([id, label, count]) => `<button class="tab ${state.filter === id ? 'active' : ''}" data-tab="${id}" aria-pressed="${state.filter === id}">${label}<span>${count}</span></button>`).join('')}</div>${search('Search teams or payment ID')}</div><div id="list-results"></div></section>`;
}

function searchMatch(row, fields) {
  const query = state.query.trim().toLowerCase();
  return fields.some(field => String(row[field] ?? '').toLowerCase().includes(query));
}

function listResults(rows, display) {
  const pageSize = 10;
  state.listPage = Math.min(state.listPage, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const start = state.listPage * pageSize;
  const end = Math.min(rows.length, start + pageSize);
  document.querySelector('#list-results').innerHTML = `${display(rows.slice(start, end))}${rows.length ? `<div class="pagination"><span>${start + 1}–${end} of ${rows.length}</span><div>
    ${btn('Previous', '', `data-paginate="-1" ${start === 0 ? 'disabled' : ''}`)}${btn('Next', '', `data-paginate="1" ${end === rows.length ? 'disabled' : ''}`)}</div></div>` : ''}`;
}

function listenList(update) {
  const main = document.querySelector('#main');
  const input = main.querySelector('#search');
  input.oninput = () => { state.query = input.value; state.listPage = 0; update(); };
  main.addEventListener('click', event => {
    const page = event.target.closest('[data-paginate]');
    if (page) { state.listPage += Number(page.dataset.paginate); update(); }
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      state.filter = tab.dataset.tab;
      state.listPage = 0;
      main.querySelectorAll('[data-tab]').forEach(button => {
        button.classList.toggle('active', button === tab);
        button.setAttribute('aria-pressed', String(button === tab));
      });
      update();
    }
  });
  update();
}

function modal(title, content, subtitle = '') {
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">${safe(title)}</h2>${subtitle ? `<p>${safe(subtitle)}</p>` : ''}</div><button class="icon-button" data-close aria-label="Close dialog">${icon('close')}</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('[data-close]').focus();
}

async function viewTeam(id) {
  const { team, members } = await api(`/registrations/${encodeURIComponent(id)}`);
  modal(team.name, `<div class="dialog-content"><div class="details-grid"><div><small>Payment status</small>${status(team.confirmed_at)}</div><div><small>Amount</small><strong>${money(team.amount)}</strong></div>
    <div><small>Payment reference</small><strong class="mono">${safe(team.payment_id)}</strong></div><div><small>Subevent</small><strong>${safe(team.event)}</strong></div></div>
    <h3>Team members <span>${members.length}</span></h3><div class="member-list">${members.map(member => `<div class="member"><span class="avatar purple">${initials(member.name)}</span>
    <div><strong>${safe(member.name)} ${member.id === team.leader_id ? '<span class="tag">Leader</span>' : ''}</strong><small>${safe(member.email)}${member.phone ? ` · ${safe(member.phone)}` : ''}</small></div>
    ${member.mail_id ? `<button class="icon-button" data-email="${member.mail_id}" aria-label="Open confirmation for ${safe(member.name)}" title="Open confirmation">${icon('qrcode', 19)}</button>` : ''}</div>`).join('')}</div>
    ${team.confirmed_at ? `<div class="callout green">${icon('check')}<span>Confirmed ${shortDate(team.confirmed_at)}. Individual QR emails are in the outbox.</span></div>` : `<form id="confirm-form" class="form confirm-form"><label class="checkbox"><input name="verified" type="checkbox" value="yes" required> I verified this payment against the payment record.</label>
    <p class="form-error" role="alert" hidden></p><div class="form-actions">${btn('Cancel', '', 'type="button" data-close')}${btn('Confirm payment', 'check', 'type="submit"', 'primary')}</div></form>`}</div>`, team.id);
  const form = dialog.querySelector('#confirm-form');
  if (form) bindForm(form, async fields => {
    const result = await api(`/registrations/${encodeURIComponent(team.id)}/confirm`, { verified: fields.verified === 'yes' });
    notify(result.alreadyConfirmed ? 'This team was already confirmed.' : `Payment confirmed. ${plural(result.queued, 'QR email')} added to the outbox.`);
    await renderPage();
    await viewTeam(team.id);
  });
}

function eventsPage(events) {
  return `${heading('Subevents', 'Set up the schedule and assign coordinators to run attendance.', btn('Create subevent', 'plus', 'data-action="new-event"', 'primary'))}
  ${events.length ? `<div class="event-grid">${events.map((event, index) => `<article class="panel event-card"><div class="event-card-top"><span class="icon-tile ${teamsColors[index % teamsColors.length]}">${icon('ticket', 21)}</span>
  <button class="icon-button" aria-label="Edit ${safe(event.name)}" title="Edit subevent" data-event-edit="${event.id}">${icon('edit', 18)}</button></div><h2>${safe(event.name)}</h2>
  <div class="event-meta"><span>${icon('pin', 16)}${safe(event.venue)}</span><span>${icon('clock', 16)}${timeLabel(event.starts_at)}</span></div>
  <div class="event-assignment"><div><small>Coordinator</small><strong>${event.coordinator ? safe(event.coordinator) : 'Unassigned'}</strong></div><span class="tag">${plural(event.teams, 'team')}</span></div>
  <button class="text-button link" data-attendance="${event.id}">View attendance ${icon('arrow', 16)}</button></article>`).join('')}</div>` : `<section class="panel">${empty('No subevents yet', 'Create the first subevent to begin assigning staff.', 'calendar')}</section>`}`;
}

async function eventForm(id) {
  const [events, staff] = await Promise.all([api('/events'), api('/staff')]);
  const event = events.find(item => item.id === id);
  if (id && !event) throw new Error('Subevent not found.');
  const coordinatorOptions = staff.filter(person => person.role === 'event' && person.active).map(person => `<option value="${safe(person.id)}" ${event?.coordinator_id === person.id ? 'selected' : ''}>${safe(person.name)} (${safe(person.id)})</option>`).join('');
  modal(event ? 'Edit subevent' : 'Create subevent', `<div class="dialog-content"><form id="event-form" class="form"><label>Subevent name<input name="name" required maxlength="80" value="${safe(event?.name)}" placeholder="e.g. Web Security Quiz"></label>
    <div class="form-row"><label>Venue<input name="venue" required maxlength="80" value="${safe(event?.venue)}" placeholder="e.g. Lab 04"></label>
    <label>Start time<input name="time" type="time" required value="${safe(event?.starts_at)}"></label></div>
    <label>Subevent coordinator<select name="coordinator"><option value="">Unassigned</option>${coordinatorOptions}</select></label>
    <button type="button" class="text-button link inline-action" id="add-coordinator">${icon('plus', 16)}Create a coordinator login</button>
    <div id="inline-coordinator" class="inline-fields" hidden><label>Coordinator name<input name="staffName" maxlength="80"></label><div class="form-row"><label>Staff ID<input name="login" minlength="3" maxlength="32" autocomplete="off"></label><label>Password<input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password"></label></div></div>
    <p class="form-error" role="alert" hidden></p><div class="form-actions">${btn('Cancel', '', 'type="button" data-close')}${btn(event ? 'Save changes' : 'Create subevent', event ? 'check' : 'plus', 'type="submit"', 'primary')}</div></form></div>`);
  const form = dialog.querySelector('#event-form');
  const inline = form.querySelector('#inline-coordinator');
  form.querySelector('#add-coordinator').onclick = event => {
    inline.hidden = !inline.hidden;
    event.currentTarget.innerHTML = inline.hidden ? `${icon('plus', 16)}Create a coordinator login` : `${icon('close', 16)}Cancel new coordinator login`;
    inline.querySelectorAll('input').forEach(input => { input.required = !inline.hidden; input.disabled = inline.hidden; });
    form.elements.coordinator.disabled = !inline.hidden;
  };
  bindForm(form, async fields => {
    if (!inline.hidden) fields.newCoordinator = { login: fields.login, name: fields.staffName, password: fields.password, role: 'event' };
    await api(`/events${id ? `/${id}` : ''}`, fields);
    dialog.close();
    notify(event ? 'Subevent updated.' : 'Subevent created.');
    renderPage();
  });
}

function staffPage(staff) {
  const rows = staff.map(person => `<tr><td><div class="identity"><span class="avatar purple">${initials(person.name)}</span><strong>${safe(person.name)}</strong></div></td>
    <td class="mono">${safe(person.id)}</td><td>${labels[person.role]}</td><td>${person.role === 'event' ? plural(person.assignments, 'subevent') : '—'}</td>
    <td><span class="status ${person.active ? 'success' : 'pending'}"><i></i>${person.active ? 'Active' : 'Disabled'}</span></td></tr>`).join('');
  return `${heading('Staff access', 'Create staff logins and see who has access to the portal.', btn('Create staff login', 'plus', 'data-action="new-staff"', 'primary'))}
  <section class="panel">${panelHead('Staff accounts', plural(staff.length, 'account'))}${table(['Name', 'Staff ID', 'Role', 'Assignments', 'Status'], rows)}</section>`;
}

function staffForm() {
  modal('Create staff login', `<div class="dialog-content"><form id="staff-form" class="form"><label>Full name<input name="name" maxlength="80" required></label>
    <label>Staff ID<input name="login" minlength="3" maxlength="32" autocomplete="off" required></label>
    <label>Password<input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><small>Use at least 10 characters.</small></label>
    <label>Role<select name="role" required><option value="event">Subevent coordinator</option><option value="desk">Registration desk</option><option value="gate">Gate staff</option></select></label>
    <p class="form-error" role="alert" hidden></p><div class="form-actions">${btn('Cancel', '', 'type="button" data-close')}${btn('Create staff login', 'plus', 'type="submit"', 'primary')}</div></form></div>`);
  bindForm(dialog.querySelector('#staff-form'), async fields => {
    const result = await api('/staff', fields);
    dialog.close();
    notify(`Staff login created for ${result.id}.`);
    renderPage();
  });
}

function attendanceTable(rows, gate, actions = false) {
  if (!rows.length) return empty(gate ? 'No gate entries yet' : 'No attendance scans yet', 'Participant scans will appear here.', 'scan');
  return table(['Participant', 'Team', 'Subevent', 'Scanned at', ...(gate ? ['ID card', ...(actions ? ['<span class="sr-only">Handover</span>'] : [])] : [])], rows.map((row, index) => `<tr>
    <td><div class="identity"><span class="avatar ${teamsColors[index % teamsColors.length]}">${initials(row.name)}</span><strong>${safe(row.name)}</strong></div></td>
    <td>${safe(row.team)}</td><td>${safe(row.event)}</td><td>${shortDate(row.scanned_at)}</td>
    ${gate ? `<td><span class="status ${row.card_at ? 'success' : 'pending'}"><i></i>${row.card_at ? 'Handed over' : 'To issue'}</span></td>
    ${actions ? `<td class="row-action">${row.card_at ? '' : btn('Record ID card', 'card', `data-card="${row.id}"`)}</td>` : ''}` : ''}</tr>`).join(''));
}

function scanPage(gate, events = []) {
  const title = gate ? 'Gate entry' : 'Event attendance';
  const copy = gate ? 'Check participants in and record when they receive their ID cards.' : 'Scan participant passes for the selected subevent.';
  if (!gate && !events.length) return `${heading(title, copy)}<section class="panel">${empty('No assigned subevents', 'Assigned subevents will appear here.', 'ticket')}</section>`;
  const eventSelect = gate ? '' : `<label class="event-select">Subevent<select id="scan-event">${events.map(event => `<option value="${event.id}" ${event.id === state.eventId ? 'selected' : ''}>${safe(event.name)}</option>`).join('')}</select></label>`;
  return `${heading(title, copy, eventSelect)}<div class="scan-grid"><section class="panel scan-panel">${panelHead('Scan participant QR', gate ? 'Use the QR code from the confirmation email.' : 'Use the same QR code the participant used at the gate.')}
    <div class="camera-area" id="camera-area"><video id="camera" playsinline muted hidden></video><div class="scan-target" aria-hidden="true">${icon('qrcode', 42)}</div></div>
    <div class="scan-controls">${btn('Start camera', 'camera', 'id="camera-button" type="button"', 'primary')}
    <label class="button secondary file-control">${icon('upload', 17)} Upload QR image<input id="qr-file" type="file" accept="image/*"></label></div>
    <form id="scan-form" class="form scan-form"><label>Participant code<div class="scan-input-row"><input id="participant-code" name="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="100" placeholder="Paste a code or use a USB scanner" required>
    ${btn('Record scan', 'arrow', 'type="submit"')}</div></label><p class="form-error" role="alert" hidden></p></form></section>
    <section class="panel scan-summary">${panelHead('Scan result', 'The latest scan appears here.')}<div id="scan-result" aria-live="polite">${empty('Ready to scan', 'A participant’s check-in details will appear here.', 'scan')}</div></section></div>
    <section class="panel scan-log">${panelHead(gate ? 'Gate attendance log' : 'Subevent attendance log', '', '<span id="log-count" class="tag"></span>')}<div id="attendance-list"></div></section>`;
}

function updateAttendance(rows, gate) {
  const list = document.querySelector('#attendance-list');
  if (!list) return;
  list.innerHTML = attendanceTable(rows, gate, true);
  document.querySelector('#log-count').textContent = plural(rows.length, 'scan');
}

function scanResult(entry, gate) {
  return `<div class="result-card"><div class="callout ${entry.duplicate ? 'orange' : 'green'}">${icon(entry.duplicate ? 'clock' : 'check')}<strong>${entry.duplicate ? 'Already checked in' : 'Attendance recorded'}</strong></div>
    <div class="identity"><span class="avatar purple">${initials(entry.name)}</span><div><strong>${safe(entry.name)}</strong><small>${safe(entry.team)} · ${safe(entry.event)}</small></div></div>
    <p>${shortDate(entry.scanned_at)}</p>${gate ? (entry.card_at ? '<span class="status success"><i></i>ID card handed over</span>' : btn('Record ID-card handover', 'card', `data-card="${entry.id}"`, 'primary')) : ''}</div>`;
}

function stopCamera() {
  cameraGeneration++;
  if (cameraFrame) cancelAnimationFrame(cameraFrame);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  const video = document.querySelector('#camera');
  if (!video) return;
  video.srcObject = null;
  video.hidden = true;
  document.querySelector('#camera-area').classList.remove('camera-live');
  const button = document.querySelector('#camera-button');
  button.disabled = false;
  button.innerHTML = `${icon('camera', 17)} Start camera`;
}

function decodeFrame(source, width, height, canvas) {
  const scale = Math.min(1, 960 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' })?.data;
}

async function startCamera(onCode) {
  if (stream) { stopCamera(); return; }
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires localhost or HTTPS. You can upload a QR image or enter the participant code.');
  const generation = ++cameraGeneration;
  const button = document.querySelector('#camera-button');
  button.disabled = true;
  let tracks;
  try {
    tracks = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (cameraGeneration !== generation) { tracks.getTracks().forEach(track => track.stop()); return; }
    stream = tracks;
    const video = document.querySelector('#camera');
    video.srcObject = stream;
    video.hidden = false;
    document.querySelector('#camera-area').classList.add('camera-live');
    await video.play();
    if (cameraGeneration !== generation) return;
    button.innerHTML = `${icon('camera', 17)} Stop camera`;
    const canvas = document.createElement('canvas');
    let lastFrame = 0;
    let lastCode = '';
    let lastCodeAt = 0;
    const frame = now => {
      if (cameraGeneration !== generation) return;
      if (now - lastFrame > 180 && video.videoWidth) {
        lastFrame = now;
        const code = decodeFrame(video, video.videoWidth, video.videoHeight, canvas);
        if (code && (code !== lastCode || now - lastCodeAt > 2500)) onCode(code);
        if (code) { lastCode = code; lastCodeAt = now; }
      }
      cameraFrame = requestAnimationFrame(frame);
    };
    cameraFrame = requestAnimationFrame(frame);
  } catch {
    if (cameraGeneration === generation) {
      stopCamera();
      throw new Error('Camera access is unavailable. Allow camera permission or use a QR image or participant code.');
    }
  } finally { button.disabled = false; }
}

function bindScanner(gate, eventId, rows) {
  const form = document.querySelector('#scan-form');
  if (!form) return;
  const page = state.page;
  const route = gate ? '/gate' : `/events/${eventId}/attendance`;
  const changeEvent = document.querySelector('#scan-event');
  if (changeEvent) changeEvent.onchange = () => { stopCamera(); state.eventId = Number(changeEvent.value); renderPage(); };
  updateAttendance(rows, gate);
  let scanning = false;
  let lastEntry;
  async function submitScan(code) {
    if (scanning || !form.isConnected) return;
    scanning = true;
    form.querySelector('.form-error').hidden = true;
    try {
      const entry = await api('/scan', { code, scope: gate ? 'gate' : 'event', eventId });
      if (!form.isConnected) return;
      lastEntry = entry;
      document.querySelector('#scan-result').innerHTML = scanResult(entry, gate);
      form.reset();
      const updated = await api(route);
      if (form.isConnected) updateAttendance(updated, gate);
    } catch (error) { if (form.isConnected) showError(form, error); }
    finally { scanning = false; }
  }
  bindForm(form, fields => submitScan(fields.code));
  document.querySelector('#camera-button').onclick = () => {
    form.querySelector('.form-error').hidden = true;
    startCamera(submitScan).catch(error => { if (form.isConnected) showError(form, error); });
  };
  document.querySelector('#qr-file').onchange = async event => {
    const input = event.currentTarget;
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    let bitmap;
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Choose an image smaller than 15 MB.');
      if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
        const image = new Image();
        const url = URL.createObjectURL(file);
        try {
          image.src = url;
          await image.decode();
          const code = decodeFrame(image, image.naturalWidth, image.naturalHeight, document.createElement('canvas'));
          if (!code) throw new Error('No QR code was found in this image.');
          await submitScan(code);
        } finally { URL.revokeObjectURL(url); }
        return;
      }
      bitmap = await createImageBitmap(file);
      const code = decodeFrame(bitmap, bitmap.width, bitmap.height, document.createElement('canvas'));
      if (!code) throw new Error('No QR code was found in this image.');
      await submitScan(code);
    } catch (error) { if (form.isConnected) showError(form, error); }
    finally { bitmap?.close(); }
  };
  document.querySelector('#main').addEventListener('click', async event => {
    const card = event.target.closest('[data-card]');
    if (!card || card.disabled) return;
    card.disabled = true;
    try {
      const result = await api(`/gate/${card.dataset.card}/card`, {});
      if (!form.isConnected || page !== state.page) return;
      if (lastEntry?.id === Number(card.dataset.card)) {
        lastEntry.card_at = result.card_at;
        document.querySelector('#scan-result').innerHTML = scanResult(lastEntry, gate);
      }
      notify(result.duplicate ? 'ID-card handover was already recorded.' : 'ID-card handover recorded.');
      const updated = await api(route);
      if (form.isConnected) updateAttendance(updated, gate);
    } catch (error) { notify(error.message, 'close'); }
    finally { card.disabled = false; }
  });
}

function outboxTable(messages) {
  if (!messages.length) return empty('No emails found', 'Try a different search or email type.', 'mail');
  return table(['Recipient', 'Email', 'Queued at', '<span class="sr-only">Preview</span>'], messages.map(message => `<tr><td><div class="identity"><span class="avatar purple">${initials(message.name)}</span><div><strong>${safe(message.name)}</strong><small>${safe(message.recipient)}</small></div></div></td>
    <td><button data-email="${message.id}" class="text-button strong">${safe(message.subject)}</button><small class="subtext">${safe(message.team)}</small></td><td>${shortDate(message.queued_at)}</td>
    <td class="row-action"><button class="icon-button" aria-label="Preview email for ${safe(message.name)}" data-email="${message.id}">${icon('eye', 18)}</button></td></tr>`).join(''));
}

function outboxPage() {
  return `${heading('Email outbox', 'Preview registration acknowledgements and individual QR confirmation emails.')}
    <div class="callout purple notice">${icon('mail')}<span>Messages in this local outbox are available for preview. Email delivery is not connected.</span></div>
    <section class="panel"><div class="list-tools"><div class="tabs" aria-label="Email type">${[['all', 'All emails'], ['confirmation', 'Confirmations'], ['acknowledgement', 'Acknowledgements']].map(([id, label]) => `<button class="tab ${state.filter === id ? 'active' : ''}" aria-pressed="${state.filter === id}" data-tab="${id}">${label}</button>`).join('')}</div>
    ${search('Search recipients or teams')}</div><div id="list-results"></div></section>`;
}

async function viewEmail(id) {
  const message = await api(`/outbox/${id}`);
  modal(message.subject, `<div class="dialog-content email-content"><div class="email-meta"><strong>To</strong><span>${safe(message.name)} &lt;${safe(message.recipient)}&gt;</span><strong>Queued</strong><span>${shortDate(message.queued_at)}</span></div>
    <p class="mail-body">${safe(message.body)}</p>${message.qr_token ? `<div class="pass"><img src="/api/outbox/${id}/qr.svg" alt="Entry and subevent attendance QR code for ${safe(message.name)}">
    <div><strong>Participant pass</strong><code>${safe(message.qr_token)}</code><a class="button secondary" href="/api/outbox/${id}/qr.svg" download="cyberfest-pass-${id}.svg">${icon('download', 16)} Download QR</a></div></div>` : ''}</div>`);
}

function reportsPage(data) {
  const { events, gate, event } = data;
  return `${heading('Reports', 'Track check-ins, ID-card handover and subevent participation.')}
  <section class="metrics report-metrics">${metric('Gate check-ins', gate.length, 'Individual participants', 'scan', 'green')}
  ${metric('ID cards issued', gate.filter(row => row.card_at).length, 'Recorded at the gate', 'card', 'purple')}${metric('Subevent scans', event.length, 'Across the schedule', 'ticket', 'blue')}</section>
  <section class="panel report-panel">${panelHead('Attendance by subevent', '', btn('Export subevents CSV', 'download', 'data-export="events"'))}
  ${events.length ? table(['Subevent', 'Venue', 'Confirmed participants', 'Attendance', 'Check-in rate'], events.map(item => `<tr><td><strong>${safe(item.name)}</strong></td><td>${safe(item.venue)}</td><td>${item.confirmed}</td><td>${item.attendance}</td><td>${item.confirmed ? Math.round(100 * item.attendance / item.confirmed) : 0}%</td></tr>`).join('')) : empty('No subevents yet', 'Create a subevent to see its attendance here.')}</section>
  <section class="panel report-panel">${panelHead('Gate attendance', '', btn('Export gate CSV', 'download', 'data-export="gate"'))}${attendanceTable(gate, true)}</section>
  <section class="panel report-panel">${panelHead('Subevent attendance', '', btn('Export attendance CSV', 'download', 'data-export="event"'))}${attendanceTable(event, false)}</section>`;
}

function downloadReport(kind, data) {
  const columns = kind === 'events' ? [['Subevent', 'name'], ['Venue', 'venue'], ['Confirmed participants', 'confirmed'], ['Attendance', 'attendance']]
    : [['Participant', 'name'], ['Team', 'team'], ['Subevent', 'event'], ['Scanned at (UTC)', 'scanned_at'], ['Staff', 'scanned_by'], ...(kind === 'gate' ? [['ID-card handover (UTC)', 'card_at']] : [])];
  const cell = value => {
    const text = String(value ?? '');
    const neutral = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${neutral.replaceAll('"', '""')}"`;
  };
  const rows = [columns.map(([label]) => cell(label)), ...data[kind].map(row => columns.map(([, key]) => cell(row[key])))];
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map(row => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `cyberfest-${kind}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderPage() {
  const sequence = ++renderSequence;
  const main = document.querySelector('#main');
  if (!main) return;
  const page = state.page;
  const current = () => sequence === renderSequence && main.isConnected;
  const paths = { overview: '/dashboard', registrations: '/registrations', events: '/events', staff: '/staff',
    gate: '/gate', attendance: '/events', outbox: '/outbox', reports: '/reports' };
  main.innerHTML = '<div class="boot" role="status">Loading…</div>';
  try {
    const data = await api(paths[page]);
    if (!current()) return;
    const replacement = main.cloneNode(false);
    main.replaceWith(replacement);
    if (page === 'overview') replacement.innerHTML = overview(data);
    if (page === 'registrations') {
      replacement.innerHTML = registrationPage(data);
      listenList(() => listResults(data.filter(team => (state.filter === 'all' || (state.filter === 'confirmed') === Boolean(team.confirmed_at))
        && searchMatch(team, ['id', 'name', 'event', 'leader', 'payment_id'])), registrationTable));
    }
    if (page === 'events') replacement.innerHTML = eventsPage(data);
    if (page === 'staff') replacement.innerHTML = staffPage(data);
    if (page === 'gate') { replacement.innerHTML = scanPage(true); bindScanner(true, null, data); }
    if (page === 'attendance') {
      state.eventId = data.some(event => event.id === state.eventId) ? state.eventId : data[0]?.id;
      const eventId = state.eventId;
      replacement.innerHTML = scanPage(false, data);
      if (eventId) {
        const rows = await api(`/events/${eventId}/attendance`);
        if (sequence === renderSequence && replacement.isConnected) bindScanner(false, eventId, rows);
      }
    }
    if (page === 'outbox') {
      replacement.innerHTML = outboxPage();
      listenList(() => listResults(data.filter(message => (state.filter === 'all' || state.filter === message.kind)
        && searchMatch(message, ['name', 'recipient', 'team', 'subject'])), outboxTable));
    }
    if (page === 'reports') {
      replacement.innerHTML = reportsPage(data);
      replacement.querySelectorAll('[data-export]').forEach(button => button.onclick = () => downloadReport(button.dataset.export, data));
    }
  } catch (error) {
    if (sequence === renderSequence && document.querySelector('#main')) {
      document.querySelector('#main').innerHTML = `<section class="panel">${empty('Could not load this page', safe(error.message))}<div class="retry">${btn('Try again', '', 'data-action="retry"')}</div></section>`;
    }
  }
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-nav], [data-action], [data-team], [data-email], [data-close], [data-event-edit], [data-attendance]');
  if (!button) return;
  const data = button.dataset;
  try {
    if (data.nav) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(data.nav);
      if (data.filter) { state.filter = data.filter; renderPage(); }
    }
    if (Object.hasOwn(data, 'close')) dialog.close();
    if (data.action === 'menu') {
      state.menu = !state.menu;
      document.querySelector('.sidebar').classList.toggle('open', state.menu);
      document.querySelector('.scrim').classList.toggle('visible', state.menu);
    }
    if (data.action === 'logout') {
      await api('/logout', {});
      stopCamera();
      state.user = null;
      state.page = '';
      renderSequence++;
      history.replaceState(null, '', '/');
      loginView();
    }
    if (data.action === 'retry') renderPage();
    if (data.action === 'new-event') await eventForm();
    if (data.action === 'new-staff') staffForm();
    if (data.action === 'schedule') await scheduleForm();
    if (data.team) await viewTeam(data.team);
    if (data.email) await viewEmail(Number(data.email));
    if (data.eventEdit) await eventForm(Number(data.eventEdit));
    if (data.attendance) { state.eventId = Number(data.attendance); navigate('attendance'); }
  } catch (error) { notify(error.message, 'close'); }
});

window.addEventListener('hashchange', () => { if (state.user) navigate(location.hash.slice(1)); });
window.addEventListener('pagehide', stopCamera);
dialog.addEventListener('close', () => { if (!dialog.open) dialog.replaceChildren(); });

async function start() {
  try {
    const session = await api('/session');
    state.user = session.user;
    state.demo = session.demo;
    if (state.user) navigate(location.hash.slice(1));
    else loginView();
  } catch (error) { app.innerHTML = `<div class="boot" role="alert">${safe(error.message)}</div>`; }
}

start();
