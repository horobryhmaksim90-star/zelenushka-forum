const SUPABASE_URL = 'https://ywudgwadstmjwpprtpuo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_mrdh-fYCI73YaG8E4PCK2w_qQsQ6aD7';
const ADMIN_CODE = 'ZELENKA2026';

const CATEGORIES = [
  {
    group: 'Главная',
    boards: [
      { id: 'news', title: 'Новости', desc: 'Официальные новости и обновления проекта Зеленушка РП', tag: 'НОВОЕ' },
      { id: 'help', title: 'Помощь', desc: 'Вопросы по игре и техническая поддержка', tag: 'НОВОЕ' },
      { id: 'complaints', title: 'Жалобы на тех. поддержку', desc: 'Обращения по работе технической поддержки', tag: '' },
      { id: 'suggestions', title: 'Предложения по улучшению', desc: 'Идеи для мода, экономики и форума', tag: '' }
    ]
  },
  {
    group: 'Игровые сервера',
    boards: [
      { id: 'srv-01', title: 'Сервер №1 — Зелёный', desc: 'Обсуждение, жалобы на игроков и заявки на фракции', tag: '' },
      { id: 'rp-bio', title: 'РП биографии', desc: 'Истории персонажей игроков', tag: '' }
    ]
  }
];

const state = {
  online: false, sb: null, view: 'home', boardId: null, threadId: null,
  user: null, users: [], threads: [], posts: [], channel: null
};

const LS_KEYS = {
  users: 'zelenushka_v6_users',
  threads: 'zelenushka_v6_threads',
  posts: 'zelenushka_v6_posts',
  session: 'zelenushka_v6_session'
};

function showError(msg) {
  const box = document.getElementById('errorBox');
  box.style.display = 'block';
  box.textContent = String(msg);
}
function clearError() {
  const box = document.getElementById('errorBox');
  box.style.display = 'none';
  box.textContent = '';
}
window.addEventListener('error', (e) => showError('JS Error: ' + (e.message || 'unknown')));
window.addEventListener('unhandledrejection', (e) => showError('Promise Error: ' + (e.reason?.message || e.reason || 'unknown')));

function readLS(k, f) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : f; } catch { return f; } }
function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function findBoard(id) {
  for (const g of CATEGORIES) { const b = g.boards.find(x => x.id === id); if (b) return b; }
  return null;
}

async function initSupabase() {
  const statusEl = document.getElementById('dbStatus');
  const bannerEl = document.getElementById('localBanner');
  const ok = typeof window.supabase !== 'undefined' && SUPABASE_URL.includes('.supabase.co') && SUPABASE_ANON_KEY.length > 20;
  if (!ok) {
    state.online = false;
    statusEl.textContent = '● Локальный режим';
    statusEl.classList.add('local');
    bannerEl.style.display = 'block';
    return;
  }
  try {
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { error } = await state.sb.from('threads').select('id').limit(1);
    if (error) throw error;
    state.online = true;
    statusEl.textContent = '● Онлайн (Supabase)';
    statusEl.classList.remove('local');
    bannerEl.style.display = 'none';
    state.channel = state.sb.channel('zelenushka-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'threads' }, () => loadData(false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => loadData(false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => loadData(false))
      .subscribe();
  } catch (err) {
    state.online = false;
    statusEl.textContent = '● Локальный режим';
    statusEl.classList.add('local');
    bannerEl.style.display = 'block';
    showError('Supabase: ' + (err.message || err));
  }
}

async function loadData(showLoader = true) {
  if (showLoader) document.getElementById('app').innerHTML = '<div class="card"><div class="empty-state">Загрузка...</div></div>';
  if (state.online && state.sb) {
    const [u, t, p] = await Promise.all([
      state.sb.from('users').select('*').order('created_at', { ascending: true }),
      state.sb.from('threads').select('*').order('created_at', { ascending: false }),
      state.sb.from('posts').select('*').order('created_at', { ascending: true })
    ]);
    const err = u.error || t.error || p.error;
    if (err) showError('Ошибка чтения Supabase: ' + err.message);
    state.users = u.data || [];
    state.threads = t.data || [];
    state.posts = p.data || [];
  } else {
    state.users = readLS(LS_KEYS.users, []);
    state.threads = readLS(LS_KEYS.threads, []);
    state.posts = readLS(LS_KEYS.posts, []);
  }
  const sess = readLS(LS_KEYS.session, null);
  if (sess) state.user = state.users.find(x => x.id === sess.id || x.username === sess.username) || sess;
  render();
}

function renderHeader() {
  const nav = document.getElementById('navActions');
  if (state.user) {
    const badge = state.user.role === 'creator' ? '<span class="badge creator">Создатель</span>' : '<span class="badge">Игрок</span>';
    nav.innerHTML = `<span class="muted">${esc(state.user.username)}${badge}</span><button class="primary" id="btnNewThread">+ Тема</button><button class="ghost" id="btnLogout">Выход</button>`;
    document.getElementById('btnNewThread').onclick = openNewThreadModal;
    document.getElementById('btnLogout').onclick = () => { state.user = null; localStorage.removeItem(LS_KEYS.session); render(); };
  } else {
    nav.innerHTML = `<button id="btnLogin">Вход</button><button class="primary" id="btnRegister">Регистрация</button>`;
    document.getElementById('btnLogin').onclick = () => openAuthModal('login');
    document.getElementById('btnRegister').onclick = () => openAuthModal('register');
  }
}

function render() {
  renderHeader();
  const app = document.getElementById('app');
  if (state.view === 'board' && state.boardId) return renderBoard(app, state.boardId);
  if (state.view === 'thread' && state.threadId) return renderThread(app, state.threadId);

  let html = '';
  for (const g of CATEGORIES) {
    html += `<div class="card"><div class="card-header">${esc(g.group)}</div>`;
    for (const b of g.boards) {
      const bThreads = state.threads.filter(t => t.board_id === b.id);
      const bPosts = state.posts.filter(p => bThreads.some(t => t.id === p.thread_id));
      const tag = b.tag ? `<span class="badge">${esc(b.tag)}</span>` : '';
      html += `<div class="board-row" data-board="${esc(b.id)}"><div><div class="board-title">${esc(b.title)}${tag}</div><div class="board-desc">${esc(b.desc)}</div></div><div class="board-meta"><div><strong>${bThreads.length}</strong> тем</div><div><strong>${bPosts.length}</strong> сообщ.</div></div></div>`;
    }
    html += '</div>';
  }
  app.innerHTML = html;
  app.querySelectorAll('[data-board]').forEach(el => el.onclick = () => { state.boardId = el.dataset.board; state.view = 'board'; render(); });
}

function renderBoard(app, boardId) {
  const board = findBoard(boardId) || { id: boardId, title: boardId };
  const list = state.threads.filter(t => t.board_id === boardId);
  let html = `<div class="crumbs"><button id="crumbHome">Главная</button><span>/</span><span>${esc(board.title)}</span></div><div class="card"><div class="card-header"><span>${esc(board.title)}</span>${state.user ? '<button class="primary" id="btnCreateInBoard">Создать тему</button>' : ''}</div>`;
  if (!list.length) html += '<div class="empty-state">Тем пока нет. Будь первым!</div>';
  for (const t of list) {
    const count = state.posts.filter(p => p.thread_id === t.id).length;
    html += `<div class="thread-row" data-thread="${esc(t.id)}"><div><div class="board-title">${esc(t.title)}</div><div class="muted">Автор: ${esc(t.author_name || 'Игрок')}</div></div><div class="board-meta">${count} сообщ.</div></div>`;
  }
  html += '</div>';
  app.innerHTML = html;
  document.getElementById('crumbHome').onclick = () => { state.view = 'home'; render(); };
  const c = document.getElementById('btnCreateInBoard'); if (c) c.onclick = openNewThreadModal;
  app.querySelectorAll('[data-thread]').forEach(el => el.onclick = () => { state.threadId = el.dataset.thread; state.view = 'thread'; render(); });
}

function renderThread(app, threadId) {
  const t = state.threads.find(x => x.id === threadId);
  if (!t) { state.view = 'home'; return render(); }
  const board = findBoard(t.board_id) || { id: t.board_id, title: t.board_id };
  const replies = state.posts.filter(p => p.thread_id === t.id);
  const canDel = state.user && (state.user.role === 'creator' || state.user.id === t.author_id);
  let html = `<div class="crumbs"><button id="crumbHome">Главная</button><span>/</span><button id="crumbBoard">${esc(board.title)}</button><span>/</span><span>${esc(t.title)}</span></div><div class="card"><div class="card-header"><span>${esc(t.title)}</span>${canDel ? '<button class="danger" id="btnDelThread">Удалить</button>' : ''}</div><div class="post"><div class="post-head"><strong>${esc(t.author_name || 'Игрок')}</strong><span class="muted">${esc((t.created_at||'').slice(0,16).replace('T',' '))}</span></div><div>${esc(t.body || '')}</div></div>`;
  for (const p of replies) {
    html += `<div class="post"><div class="post-head"><strong>${esc(p.author_name || 'Игрок')}</strong><span class="muted">${esc((p.created_at||'').slice(0,16).replace('T',' '))}</span></div><div>${esc(p.body || '')}</div></div>`;
  }
  html += '</div>';
  if (state.user) {
    html += `<div class="card"><div class="card-header">Ответить</div><div class="post"><div class="field"><textarea id="replyBody" rows="3"></textarea></div><button class="primary" id="btnSendReply">Отправить</button></div></div>`;
  }
  app.innerHTML = html;
  document.getElementById('crumbHome').onclick = () => { state.view = 'home'; render(); };
  document.getElementById('crumbBoard').onclick = () => { state.boardId = t.board_id; state.view = 'board'; render(); };
  const d = document.getElementById('btnDelThread'); if (d) d.onclick = () => deleteThread(t.id);
  const r = document.getElementById('btnSendReply'); if (r) r.onclick = () => sendReply(t.id);
}

function openModal(html) {
  const b = document.getElementById('modalBackdrop');
  document.getElementById('modalBox').innerHTML = html;
  b.classList.add('open');
  b.onclick = (e) => { if (e.target === b) closeModal(); };
}
function closeModal() { document.getElementById('modalBackdrop').classList.remove('open'); }

function openAuthModal(mode) {
  const reg = mode === 'register';
  openModal(`<h3 style="margin:0 0 12px;">${reg ? 'Регистрация' : 'Вход'}</h3><div class="field"><label>Никнейм</label><input id="authNick" /></div><div class="field"><label>Пароль</label><input id="authPass" type="password" /></div><div class="field"><label>Код создателя</label><input id="authCode" /></div><div style="display:flex;gap:8px;justify-content:flex-end;"><button id="btnCancelModal">Отмена</button><button class="primary" id="btnSubmitAuth">ОК</button></div>`);
  document.getElementById('btnCancelModal').onclick = closeModal;
  document.getElementById('btnSubmitAuth').onclick = () => submitAuth(mode);
}

async function submitAuth(mode) {
  clearError();
  const username = document.getElementById('authNick').value.trim();
  const password = document.getElementById('authPass').value.trim();
  const code = document.getElementById('authCode').value.trim();
  if (username.length < 2 || password.length < 4) return showError('Ник от 2 символов, пароль от 4.');
  const isCreator = code === ADMIN_CODE;
  const existing = state.users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (mode === 'register') {
    if (existing) return showError('Ник уже занят.');
    const u = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), username, password, role: isCreator ? 'creator' : 'member', created_at: new Date().toISOString() };
    if (state.online && state.sb) { const { error } = await state.sb.from('users').insert(u); if (error) return showError(error.message); }
    else { state.users.push(u); writeLS(LS_KEYS.users, state.users); }
    state.user = u; writeLS(LS_KEYS.session, u);
  } else {
    if (!existing || existing.password !== password) return showError('Неверный ник или пароль.');
    if (isCreator && existing.role !== 'creator') {
      existing.role = 'creator';
      if (state.online && state.sb) await state.sb.from('users').update({ role: 'creator' }).eq('id', existing.id);
      else writeLS(LS_KEYS.users, state.users);
    }
    state.user = existing; writeLS(LS_KEYS.session, existing);
  }
  closeModal(); render();
}

function openNewThreadModal() {
  const opts = CATEGORIES.flatMap(g => g.boards).map(b => `<option value="${esc(b.id)}" ${b.id===state.boardId?'selected':''}>${esc(b.title)}</option>`).join('');
  openModal(`<h3 style="margin:0 0 12px;">Новая тема</h3><div class="field"><label>Раздел</label><select id="threadBoard">${opts}</select></div><div class="field"><label>Заголовок</label><input id="threadTitle" /></div><div class="field"><label>Текст</label><textarea id="threadBody" rows="4"></textarea></div><div style="display:flex;gap:8px;justify-content:flex-end;"><button id="btnCancelModal">Отмена</button><button class="primary" id="btnSaveThread">Опубликовать</button></div>`);
  document.getElementById('btnCancelModal').onclick = closeModal;
  document.getElementById('btnSaveThread').onclick = createThread;
}

async function createThread() {
  clearError();
  const board_id = document.getElementById('threadBoard').value;
  const title = document.getElementById('threadTitle').value.trim();
  const body = document.getElementById('threadBody').value.trim();
  if (!title || !body) return showError('Заполните заголовок и текст.');
  const t = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), board_id, title, body, author_id: state.user.id, author_name: state.user.username, created_at: new Date().toISOString() };
  if (state.online && state.sb) { const { error } = await state.sb.from('threads').insert(t); if (error) return showError(error.message); }
  else { state.threads.unshift(t); writeLS(LS_KEYS.threads, state.threads); }
  closeModal(); state.boardId = board_id; state.threadId = t.id; state.view = 'thread'; await loadData(false);
}

async function sendReply(threadId) {
  clearError();
  const body = document.getElementById('replyBody').value.trim();
  if (!body || !state.user) return;
  const p = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), thread_id: threadId, body, author_id: state.user.id, author_name: state.user.username, created_at: new Date().toISOString() };
  if (state.online && state.sb) { const { error } = await state.sb.from('posts').insert(p); if (error) return showError(error.message); }
  else { state.posts.push(p); writeLS(LS_KEYS.posts, state.posts); }
  await loadData(false);
}

async function deleteThread(threadId) {
  if (!confirm('Удалить тему?')) return;
  if (state.online && state.sb) { const { error } = await state.sb.from('threads').delete().eq('id', threadId); if (error) return showError(error.message); }
  else { state.threads = state.threads.filter(t => t.id !== threadId); state.posts = state.posts.filter(p => p.thread_id !== threadId); writeLS(LS_KEYS.threads, state.threads); writeLS(LS_KEYS.posts, state.posts); }
  state.view = 'board'; await loadData(false);
}

document.getElementById('brandHome').onclick = () => { state.view = 'home'; render(); };
(async function boot() { await initSupabase(); await loadData(true); })();
