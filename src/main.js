/* Démarrage : connexion, choix de l'écran (connexion, première ouverture, attente de validation, appli), navigation. */
import { READY, EMU, SECRET_KEY } from './config.js';
import { onAuth, loginGoogle, loginMail, signupMail, resetMail, logout, val, put, watch, presence, putWithSecret, frError, TS, newKey, limitToLast, providerOf } from './fb.js';
import { S, emit, onState, can, groupeTache, etatDe, comsNonLus } from './state.js';
import { h, ic, $, $$, toast, clear, field, input, fill, modal } from './ui.js';
import { icon, GOOGLE } from './icons.js';
import { SEED_JEUX, SEED_MAJ } from './seed.js';
import { calculerSemaines, cumulTemps } from './activite.js';
import { avatar, counter } from './pages/common.js';
import * as accueil from './pages/accueil.js';
import * as jeux from './pages/jeux.js';
import * as taches from './pages/taches.js';
import * as objectifs from './pages/objectifs.js';
import * as stats from './pages/stats.js';
import * as retours from './pages/retours.js';
import * as idees from './pages/idees.js';
import * as chat from './pages/chat.js';
import * as equipe from './pages/equipe.js';
import { votesEnAttente } from './pages/votes.js';
import * as compte from './pages/compte.js';

const PAGES = {
  accueil: { label: 'Accueil', icon: 'home', mod: accueil },
  jeux: { label: 'Jeux', icon: 'games', mod: jeux },
  taches: { label: 'Tâches', icon: 'tasks', mod: taches },
  objectifs: { label: 'Objectifs', icon: 'flag', mod: objectifs },
  stats: { label: 'Statistiques', icon: 'chart', mod: stats, perm: 'stats' },
  retours: { label: 'Retours', icon: 'star', mod: retours, perm: 'retours' },
  idees: { label: 'Idées et bugs', icon: 'bulb', mod: idees, perm: 'idees' },
  chat: { label: 'Chat', icon: 'chat', mod: chat, perm: 'chat' },
  equipe: { label: 'Équipe', icon: 'users', mod: equipe },
  compte: { label: 'Mon compte', icon: 'user', mod: compte, hidden: true }
};
const MOBILE_TABS = ['accueil', 'taches', 'chat', 'idees'];
const screen = $('#screen');
const INAPP = /FBAN|FBAV|FB_IAB|Instagram|Messenger|LinkedInApp|Snapchat|TikTok/i.test(navigator.userAgent);

/* ---------- écrans hors appli ---------- */
function authCard(...kids) {
  leaveApp();
  fill(screen, h('div.auth', h('div.auth-card', h('img.auth-logo', { src: 'icons/logo.svg', alt: '' }), ...kids),
    h('p.auth-foot', 'Dev · l’espace de travail de nos jeux')));
}
function showBoot() {
  if (inApp) return;
  fill(screen, h('div.boot', h('img', { src: 'icons/logo.svg', alt: '' }), h('span.spin')));
}

let signupName = '';
function showLogin(msg = '') {
  let mode = 'login';
  const err = h('p.err', { role: 'alert' }, msg);
  const fNom = input({ autocomplete: 'name', placeholder: 'Léa Martin', maxlength: 60 });
  const fMail = input({ type: 'email', autocomplete: 'email', placeholder: 'prenom@exemple.fr', required: true });
  const fPass = input({ type: 'password', autocomplete: 'current-password', placeholder: '6 caractères au moins', required: true, minlength: 6 });
  const nomField = field('Prénom et nom', fNom);
  const submit = h('button.btn.primary.wide', { type: 'submit' }, 'Se connecter');
  const swap = h('button.link', { type: 'button', onclick: () => setMode(mode === 'login' ? 'signup' : 'login') });
  const forgot = h('button.link', { type: 'button', onclick: async () => {
    if (!fMail.value.trim()) { err.textContent = 'Écris d’abord ton adresse e-mail, puis clique à nouveau.'; fMail.focus(); return; }
    try { await resetMail(fMail.value.trim()); err.textContent = ''; toast('E-mail envoyé : suis le lien pour choisir un nouveau mot de passe.', 'good'); }
    catch (e) { err.textContent = frError(e); }
  } }, 'Mot de passe oublié ?');
  const setMode = (m) => {
    mode = m; nomField.hidden = m !== 'signup'; fPass.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    submit.textContent = m === 'signup' ? 'Créer mon compte' : 'Se connecter';
    swap.textContent = m === 'signup' ? 'J’ai déjà un compte' : 'Créer un compte'; forgot.hidden = m === 'signup'; err.textContent = '';
  };
  const busy = (b) => $$('button, input', screen).forEach((x) => (x.disabled = b));
  const form = h('form.auth-form', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const mail = fMail.value.trim(), pass = fPass.value;
    if (mode === 'signup' && !fNom.value.trim()) { err.textContent = 'Écris ton prénom et ton nom, pour que l’équipe te reconnaisse.'; fNom.focus(); return; }
    busy(true);
    try {
      if (mode === 'signup') { signupName = fNom.value.trim().slice(0, 60); await signupMail(mail, pass, signupName); }
      else await loginMail(mail, pass);
    } catch (e2) { err.textContent = frError(e2); busy(false); }
  } }, nomField, field('Adresse e-mail', fMail), field('Mot de passe', fPass), err, submit);
  const google = h('button.btn.google.wide', { type: 'button', onclick: async () => {
    err.textContent = ''; busy(true);
    try { await loginGoogle(); } catch (e) { err.textContent = frError(e); busy(false); }
  } }, h('span', { html: GOOGLE }), 'Continuer avec Google');
  authCard(h('h1', 'Dev'), h('p.sub', 'L’espace de travail de nos jeux'),
    !READY ? h('div.note.warn', ic('info'), h('span', 'L’appli n’est pas encore branchée à sa base Firebase. Elle s’ouvrira dès que l’administrateur aura fini de la configurer.')) : null,
    INAPP ? h('div.note', ic('info'), h('span', 'La connexion Google ne marche pas dans Messenger ni Instagram : ouvre cette page dans Safari ou Chrome, ou connecte-toi avec ton e-mail.')) : null,
    google, h('div.or', h('span', 'ou avec ton e-mail')), form, h('div.auth-links', swap, forgot),
    h('p.small', 'Accès réservé à l’équipe : après ta première connexion, l’administrateur valide ton compte.'));
  setMode('login');
  if (!READY) busy(true);
}

function showSetup() {
  const known = (() => { try { return localStorage.getItem(SECRET_KEY) || ''; } catch { return ''; } })();
  const err = h('p.err', { role: 'alert' });
  const fKey = input({ type: 'password', autocomplete: 'off', placeholder: 'Secret de la base de données' });
  const go = async (secret) => {
    if (!secret) { err.textContent = 'Colle le secret de la base.'; return; }
    err.textContent = ''; $$('button, input', screen).forEach((x) => (x.disabled = true));
    try { await putWithSecret('dev/owner', S.uid, secret); toast('Tu es l’administrateur de l’appli.', 'good'); }
    catch (e) { err.textContent = e.message === 'secret' ? 'Ce secret n’est pas le bon.' : 'Impossible d’écrire dans la base : ' + e.message; $$('button, input', screen).forEach((x) => (x.disabled = false)); }
  };
  authCard(h('h1', 'Première ouverture'), h('p.sub', 'Personne n’administre encore cette appli.'),
    known
      ? [h('p', 'Ce navigateur connaît le secret de la base (celui de la page des statistiques) : c’est toi le créateur des jeux.'),
        err, h('button.btn.primary.wide', { type: 'button', onclick: () => go(known) }, ic('key'), 'Je suis l’administrateur')]
      : [h('p', 'Si tu es le créateur des jeux, colle le secret de la base (Firebase › Paramètres du projet › Comptes de service › Codes secrets de la base de données). Il sert une seule fois et n’est gardé nulle part.'),
        field('Secret de la base', fKey), err, h('button.btn.primary.wide', { type: 'button', onclick: () => go(fKey.value.trim()) }, ic('key'), 'Devenir administrateur')],
    h('p.small', 'Sinon, attends que l’administrateur ait ouvert l’appli, puis reviens.'),
    h('div.auth-links', h('button.link', { type: 'button', onclick: () => logout() }, 'Se déconnecter')));
}

let demandeStop = null;
async function showWaiting() {
  const user = S.user;
  let d = null;
  try { d = await val('dev/demandes/' + S.uid); } catch { d = null; }
  if (!S.user || S.user !== user || S.me || S.admin) return;
  if (!d) {
    const nom = (signupName || user.displayName || (user.email || 'Sans nom').split('@')[0]).slice(0, 60);
    try { await put('dev/demandes/' + S.uid, { nom, email: (user.email || '').slice(0, 200), t: TS() }); } catch (e) { console.warn(e); }
  }
  demandeStop?.();
  demandeStop = watch('dev/demandes/' + S.uid, (dd) => {
    if (S.me || S.admin || !S.user) return;
    const refused = !!dd?.refus;
    authCard(h('h1', refused ? 'Accès non accordé' : 'Demande envoyée'),
      refused
        ? h('p', 'L’administrateur n’a pas validé ce compte, ou l’a retiré de l’équipe. Si c’est une erreur, contacte-le.')
        : [h('p', `Bonjour ${(dd?.nom || user.displayName || '').split(' ')[0] || ''} ! L’administrateur doit valider ton compte.`), h('p.small', 'Cette page s’ouvrira toute seule dès que c’est fait.'), h('div.waitdots', h('i'), h('i'), h('i'))],
      h('p.small.mono.center', user.email || ''),
      h('div.auth-links', h('button.link', { type: 'button', onclick: () => logout() }, 'Se déconnecter')));
    screen.querySelector('.auth-card')?.classList.add('centered');
  });
  stops.push(() => { demandeStop?.(); demandeStop = null; });
}

/* ---------- l'appli ---------- */
let stops = [], appStops = [], cond = {}, inApp = false, current = '', cleanup = null;
const loaded = { owner: false, me: false };
const stopList = (l) => { for (const f of l.splice(0)) { try { f(); } catch { /* déjà arrêté */ } } };

onAuth((user) => {
  stopList(stops); leaveApp();
  Object.assign(S, { user, uid: user?.uid || '', admin: false, proprio: false, me: null, owner: null });
  loaded.owner = loaded.me = false;
  if (!READY || !user) { showLogin(); return; }
  showBoot();
  stops.push(watch('dev/owner', (o, _, e) => { if (e) { authCard(h('h1', 'Base inaccessible'), h('p', 'L’appli n’a pas encore le droit de lire sa base : les règles de sécurité de Firebase ne sont pas encore les siennes.'), h('p.small', 'Administrateur : colle le fichier regles-firebase.json dans Firebase › Realtime Database › Règles, publie, puis recharge cette page.'), h('button.btn.primary.wide', { type: 'button', onclick: () => location.reload() }, 'Recharger'), h('div.auth-links', h('button.link', { onclick: () => logout() }, 'Se déconnecter'))); return; } S.owner = o; loaded.owner = true; decide(); }));
  stops.push(watch('dev/membres/' + user.uid, (m) => { S.me = m; loaded.me = true; decide(); }));
});

let adminFixing = false;
async function decide() {
  if (!loaded.owner || !loaded.me) return;
  if (!S.owner) { leaveApp(); showSetup(); return; }
  S.proprio = S.owner === S.uid;
  S.admin = S.proprio || S.me?.role === 'admin';
  if (S.proprio && !S.me) {
    if (adminFixing) return; adminFixing = true;
    try { await becomeAdmin(); } catch (e) { toast(frError(e), 'bad'); } finally { adminFixing = false; }
    return;
  }
  if (S.me) { enterApp(); return; }
  leaveApp(); showBoot(); showWaiting();
}

async function becomeAdmin() {
  const u = S.user, nom = (u.displayName || signupName || (u.email || 'Administrateur').split('@')[0]).slice(0, 60);
  await put('dev/demandes/' + u.uid, { nom, email: (u.email || '').slice(0, 200), t: TS() });
  await put('dev/membres/' + u.uid, { nom, role: 'admin', perm: { stats: true, retours: true, idees: true, chat: true }, t: TS() });
  if (!(await val('dev/config/init'))) {
    if (!(await val('dev/jeux'))) await put('dev/jeux', SEED_JEUX);
    if (!(await val('dev/majs'))) await put('dev/majs/' + newKey('dev/majs'), { ...SEED_MAJ, t: TS() });
    await put('dev/config/init', true);
  }
}

function enterApp() {
  if (inApp) { syncCond(); suivi(); emit('me'); drawNav(); route(); return; }
  inApp = true;
  document.body.classList.add('in-app');
  const keep = (path, key, ...q) => appStops.push(watch(path, (v) => { S[key] = v || {}; emit(key); }, ...q));
  keep('dev/membres', 'membres');
  keep('dev/jeux', 'jeux');
  keep('dev/taches', 'taches');
  keep('dev/majs', 'majs');
  keep('dev/presence', 'presence');
  keep('dev/lu/' + S.uid, 'lu');
  keep('dev/activite', 'activite');
  keep('dev/votes', 'votes');
  appStops.push(presence(S.uid), suiviComs(), suiviRegles());
  suivi();
  syncCond();
  buildShell();
  route();
  setTimeout(nouveautes, 1200);
}
/* « Quoi de neuf » : la nouveauté de nouveautes.json pas encore vue sur cet appareil (la même que le mail de mise à jour). */
const VU_KEY = 'dev-nouveautes-vu';
async function nouveautes() {
  const force = /[?&]nouveautes/.test(location.search);
  if (!inApp || (!force && (S.admin || navigator.webdriver))) return;
  let L; try { L = await (await fetch('nouveautes.json', { cache: 'no-cache' })).json(); } catch { return; }
  L = (L || []).filter((x) => x && typeof x.n === 'number').sort((a, b) => b.n - a.n);
  const vu = Number(localStorage.getItem(VU_KEY) || 0);
  const neuves = force ? L.slice(0, 1) : L.filter((x) => x.n > vu).slice(0, 3);
  if (!neuves.length || !inApp) return;
  localStorage.setItem(VU_KEY, String(L[0].n));
  modal({ title: 'Quoi de neuf dans Dev', body: h('div.news', neuves.map((x) => h('div.news-i', h('b', x.titre), h('ul', (x.points || []).map((p) => h('li', p)))))),
    actions: [{ label: 'Plus tard', kind: 'ghost' }, ...(neuves[0].lien ? [{ label: 'Voir', kind: 'primary', onClick: () => { location.hash = neuves[0].lien; } }] : [])] });
}
/* Avancée de la semaine : seul l'administrateur peut lire tous les rendus et tout le chat ; son appli recalcule
   le bilan des 8 dernières semaines dès qu'une action arrive et le range dans dev/activite, que toute l'équipe lit sur l'accueil. */
/* Le bilan d'activité est tenu par l'appli d'un administrateur (démarré ou arrêté si le rôle change). */
let suiviStop = null;
function suivi() {
  if (S.admin && !suiviStop) suiviStop = suiviActivite();
  else if (!S.admin && suiviStop) { suiviStop(); suiviStop = null; }
}
function suiviActivite() {
  let rendus = null, chatAll = null, coms = null, timer = 0, dernier = '';
  const stable = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
  const go = () => { clearTimeout(timer); timer = setTimeout(async () => {
    if (!rendus || !chatAll || !coms) return;
    const A = calculerSemaines({ rendus, idees: S.idees, chat: chatAll, majs: S.majs, taches: S.taches, comsRendus: coms });
    /* temps de travail de chacun depuis le début, par type (carte « Mon temps de travail » de Mon compte) */
    const cumul = cumulTemps({ rendus, taches: S.taches }); if (Object.keys(cumul).length) A._cumul = cumul;
    S.activiteLocale = A; emit('activite');
    const j = stable(A);
    const stocke = stable(Object.fromEntries(Object.entries(S.activite || {}).filter(([k]) => k !== '_t')));
    if (j === dernier || j === stocke) return;
    dernier = j;
    try { await put('dev/activite', { ...A, _t: TS() }); S.activiteErreur = false; } catch { S.activiteErreur = true; dernier = ''; emit('activite'); }
  }, 2500); };
  const stops = [
    watch('dev/rendus', (v) => { rendus = v || {}; go(); }),
    watch('dev/chat', (v) => { chatAll = v || {}; go(); }),
    watch('dev/comsRendus', (v) => { coms = v || {}; go(); }),
    onState((w) => { if (w.has('idees') || w.has('majs') || w.has('taches')) go(); })
  ];
  const heure = setInterval(go, 3600e3); // la semaine change le lundi
  return () => { clearTimeout(timer); clearInterval(heure); stops.forEach((f) => f()); };
}
/* Quelles règles sont en ligne ? dev/regles/<nouveauté> n'est lisible qu'avec les règles qui la permettent : lecture refusée = les anciennes sont
   encore là, l'appli cache ce qui en dépend (S.regles). On réessaie chaque minute et au retour sur l'appli : dès que les règles sont collées, tout apparaît. */
const NOUVEAUTES_REGLES = ['reactions'];
function suiviRegles() {
  let fini = false, enCours = false;
  const essai = async () => {
    if (fini || enCours || document.visibilityState !== 'visible') return;
    enCours = true;
    for (const k of NOUVEAUTES_REGLES) if (!S.regles[k]) { try { await val('dev/regles/' + k); if (!fini) { S.regles[k] = true; emit('regles'); } } catch { /* refusé, ou hors ligne */ } }
    enCours = false;
    if (NOUVEAUTES_REGLES.every((k) => S.regles[k])) stop();
  };
  const minute = setInterval(essai, 60e3);
  document.addEventListener('visibilitychange', essai);
  const stop = () => { fini = true; clearInterval(minute); document.removeEventListener('visibilitychange', essai); };
  essai();
  return () => { stop(); S.regles = {}; };
}
/* Commentaires des rendus sur les tâches qui me sont confiées (et donc sur mes rendus) : pour le badge de l'onglet Tâches. */
function suiviComs() {
  const W = new Map();
  const sync = () => {
    const want = new Set(Object.entries(S.taches || {}).filter(([, t]) => t.pour?.[S.uid]).map(([id]) => id));
    for (const [id, stop] of W) if (!want.has(id)) { stop(); W.delete(id); delete S.comsRendus[id]; emit('comsRendus'); }
    for (const id of want) if (!W.has(id)) W.set(id, watch('dev/comsRendus/' + id, (v) => { S.comsRendus[id] = v || {}; emit('comsRendus'); }));
  };
  const off = onState((w) => { if (w.has('taches') || w.has('me')) sync(); });
  sync();
  return () => { off(); W.forEach((stop) => stop()); W.clear(); S.comsRendus = {}; };
}
/* Écoutes qui dépendent des permissions (elles peuvent changer pendant que l'appli est ouverte). */
function syncCond() {
  const want = { demandes: S.admin, chat: can('chat'), idees: can('idees') };
  for (const [k, on] of Object.entries(want)) {
    if (on && !cond[k]) {
      if (k === 'demandes') cond[k] = watch('dev/demandes', (v) => { S.demandes = v || {}; emit('demandes'); });
      if (k === 'chat') cond[k] = watch('dev/chat', (v) => { S.chat = v || {}; emit('chat'); }, limitToLast(40));
      if (k === 'idees') cond[k] = watch('dev/idees', (v) => { S.idees = v || {}; emit('idees'); });
    } else if (!on && cond[k]) { cond[k](); delete cond[k]; S[k] = {}; emit(k); }
  }
}
function leaveApp() {
  if (!inApp) return;
  inApp = false; leavePage(); stopList(appStops); if (suiviStop) { suiviStop(); suiviStop = null; }
  for (const k of Object.keys(cond)) { cond[k](); delete cond[k]; }
  Object.assign(S, { membres: {}, jeux: {}, taches: {}, majs: {}, demandes: {}, presence: {}, lu: {}, chat: {}, idees: {}, activite: {}, votes: {}, activiteLocale: null });
  document.body.classList.remove('in-app');
}
function leavePage() { if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } } cleanup = null; current = ''; }

/* ---------- cadre : menu, barre du bas, badges ---------- */
function buildShell() {
  fill(screen, h('div.shell',
    h('aside.side', h('a.brand', { href: '#/accueil' }, h('img', { src: 'icons/logo.svg', alt: '' }), h('span', 'Dev')), h('nav.nav#nav', { 'aria-label': 'Pages' }), h('div.side-foot#sideFoot')),
    h('div.mainwrap', h('header.mtop', h('a.brand', { href: '#/accueil' }, h('img', { src: 'icons/logo.svg', alt: '' }), h('span#mTitle', 'Dev')), h('a.mtop-me#mMe', { href: '#/compte', 'aria-label': 'Mon compte' })),
      h('main.main#view', { tabindex: '-1' })),
    h('nav.tabbar#tabbar', { 'aria-label': 'Pages' })));
  drawNav();
}
function badges() {
  const T = Object.values(S.taches || {});
  const mine = T.filter((t) => t.pour?.[S.uid] && groupeTache(t) !== 'fini' && ['a_faire', 'en_cours', 'a_revoir'].includes(etatDe(t, S.uid))).length;
  const toCheck = S.admin ? T.filter((t) => groupeTache(t) === 'rendu').length : 0;
  const luChat = S.lu?.chat || 0;
  const unread = Object.values(S.chat || {}).filter((m) => m.t > luChat && m.par !== S.uid).length;
  const pending = S.admin ? Object.entries(S.demandes || {}).filter(([u, d]) => !d.refus && !S.membres[u]).length : 0;
  const newIdeas = S.admin ? Object.values(S.idees || {}).filter((i) => i.statut === 'nouveau' && i.t > (S.lu?.idees || 0)).length : 0;
  const coms = Object.keys(S.comsRendus || {}).reduce((n, tid) => n + comsNonLus(tid), 0); // nouveaux commentaires sur mes tâches
  return { taches: (S.admin ? toCheck : mine) + coms, chat: unread, equipe: pending + votesEnAttente(), idees: newIdeas };
}
function drawNav() {
  if (!inApp) return;
  const nav = $('#nav'), tabs = $('#tabbar'), b = badges();
  if (!nav) return;
  const visible = Object.entries(PAGES).filter(([, p]) => !p.hidden && (!p.perm || can(p.perm)));
  fill(nav, ...visible.map(([k, p]) => h('a' + (k === current ? '.on' : ''), { href: '#/' + k, 'aria-current': k === current ? 'page' : null }, ic(p.icon), h('span', p.label), counter(b[k], k === 'taches' || k === 'equipe' ? 'hot' : ''))));
  const tabKeys = MOBILE_TABS.filter((k) => !PAGES[k].perm || can(PAGES[k].perm));
  const more = visible.map(([k]) => k).filter((k) => !tabKeys.includes(k));
  fill(tabs, ...tabKeys.map((k) => h('a' + (k === current ? '.on' : ''), { href: '#/' + k }, h('span.tb-i', ic(PAGES[k].icon), counter(b[k], 'dot')), h('span.tb-l', PAGES[k].label.split(' ')[0]))),
    h('button' + (more.includes(current) || current === 'compte' ? '.on' : ''), { type: 'button', onclick: () => openMore(more) }, h('span.tb-i', ic('menu'), counter(more.reduce((a, k) => a + (b[k] || 0), 0), 'dot')), h('span.tb-l', 'Plus')));
  const me = S.uid;
  fill($('#sideFoot'), h('a.me' + (current === 'compte' ? '.on' : ''), { href: '#/compte' }, avatar(me, 'sm'), h('span.me-t', h('b', S.me?.nom || S.user?.displayName || ''), h('small', S.admin ? 'Administrateur' : 'Mon compte'))));
  fill($('#mMe'), avatar(me, 'sm'));
}
function openMore(keys) {
  const sheet = h('div.sheet-wrap', { onclick: (e) => { if (e.target === sheet) close(); } },
    h('div.sheet', h('div.sheet-grip'), ...[...keys, 'compte'].map((k) => h('a.sheet-i', { href: '#/' + k, onclick: () => close() }, ic(PAGES[k].icon), h('span', PAGES[k].label), counter(badges()[k])))));
  const close = () => { sheet.classList.add('out'); setTimeout(() => sheet.remove(), 180); };
  document.body.append(sheet);
}
onState((what) => { if (inApp && [...what].some((w) => ['taches', 'chat', 'lu', 'demandes', 'membres', 'me', 'idees', 'presence', 'votes', 'comsRendus'].includes(w))) drawNav(); });

/* ---------- navigation par l'adresse (#/page/…) ---------- */
function route() {
  if (!inApp) return;
  const [name, ...rest] = (location.hash.replace(/^#\/?/, '') || 'accueil').split('/');
  let key = PAGES[name] ? name : 'accueil';
  if (PAGES[key].perm && !can(PAGES[key].perm)) key = 'accueil';
  const args = rest.map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const sig = key + '/' + args.join('/');
  if (sig === route.sig && cleanup) { drawNav(); return; }
  leavePage(); route.sig = sig; current = key;
  const view = $('#view'); clear(view); view.className = 'main page-' + key;
  try { cleanup = PAGES[key].mod.render(view, args) || null; }
  catch (e) { console.error(e); fill(view, h('div.empty', ic('alert'), h('b', 'Cette page a rencontré un problème'), h('p', String(e.message || e)))); }
  $('#mTitle').textContent = PAGES[key].label;
  document.title = `${PAGES[key].label} · Dev`;
  window.scrollTo(0, 0);
  drawNav();
}
addEventListener('hashchange', () => { route.sig = ''; route(); });
export const go = (hash) => { if (location.hash === hash) { route.sig = ''; route(); } else location.hash = hash; };
window.__dev = { S, go, EMU, provider: () => providerOf(S.user) };

/* ---------- appli installable ---------- */
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
