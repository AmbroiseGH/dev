/* Équipe : tout le monde voit qui en fait partie ; l'administrateur valide les comptes et règle les permissions. */
import { S, onState, PERMS, PRESETS, roleLabel, membresList, online, prenom } from '../state.js';
import { put, patch, del, TS, frError } from '../fb.js';
import { h, ic, toast, confirmBox, empty, ago, copy, pill, fill } from '../ui.js';
import { head, avatar, card } from './common.js';
import { votesSection } from './votes.js';

export function render(view) {
  const draw = () => {
    const team = membresList();
    const D = Object.entries(S.demandes || {});
    const pending = D.filter(([u, d]) => !d.refus && !S.membres[u]).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
    const refused = D.filter(([u, d]) => d.refus && !S.membres[u]);
    const link = location.origin + location.pathname;
    const act = document.activeElement, focusVote = act?.tagName === 'TEXTAREA' ? act.closest('[data-vote]')?.dataset.vote : '';
    fill(view, 
      head('Équipe', S.admin ? 'Valide les nouveaux comptes, choisis ce que chacun peut voir, et décidez ensemble par des votes.' : 'Les personnes qui travaillent sur nos jeux, et les votes pour décider ensemble.'),
      votesSection(),
      S.admin ? card('Inviter quelqu’un', h('p', 'Envoie-lui l’adresse de l’appli. Il crée son compte (Google ou e-mail), puis sa demande apparaît ici : tu choisis alors ce qu’il peut voir.'),
        h('div.copyline', h('code', link), h('button.btn.ghost.sm', { onclick: () => copy(link) }, ic('copy'), 'Copier'))) : null,
      S.admin && pending.length ? card(`Demandes en attente (${pending.length})`, h('div.rows', pending.map(([u, d]) => h('div.row.req',
        h('span.row-main', h('b', d.nom), h('span.row-sub', `${d.email || 'sans e-mail'} · ${ago(d.t)}`)),
        h('div.row-actions', h('button.btn.sm.primary', { onclick: () => accept(u, d, 'collab') }, ic('check'), 'Collaborateur'), h('button.btn.sm.ghost', { onclick: () => accept(u, d, 'invite') }, 'Invité'),
          h('button.btn.sm.danger-ghost', { onclick: () => refuse(u, d) }, 'Refuser')))))) : null,
      S.admin ? h('p.muted.small.legend', ic('info'), h('span', h('b', 'Collaborateur'), ' : voit tout (statistiques, retours et photos du formulaire, idées et bugs, chat). ', h('b', 'Invité'), ' : sans statistiques ni retours du formulaire. Tu peux ensuite cocher ou décocher chaque accès. ', S.proprio ? h('b', 'Administrateur') : null, S.proprio ? ' : peut tout faire comme toi (tâches, objectifs, équipe, réponses aux idées, votes) ; toi seul nommes ou retires un administrateur. ' : null, ' Tout le monde voit l’accueil, les jeux, les tâches, les objectifs et l’équipe, et peut rendre le travail des tâches qu’on lui confie.')) : null,
      h('div.members', team.map((m) => memberCard(m))),
      S.admin && refused.length ? card('Accès refusés ou retirés', h('div.rows', refused.map(([u, d]) => h('div.row', h('span.row-main', h('b', d.nom), h('span.row-sub', d.email || '')), h('button.btn.sm.ghost', { onclick: () => accept(u, d, 'invite') }, 'Réintégrer comme invité'))))) : null,
      !team.length ? empty('users', 'Personne', '') : null);
    const ta = focusVote && view.querySelector(`[data-vote="${focusVote}"] textarea`);
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  };
  const stop = onState((w) => { if (['membres', 'demandes', 'presence', 'votes', 'idees'].some((k) => w.has(k))) draw(); });
  draw();
  return stop;
}

/* Le créateur gère tout le monde (et nomme les administrateurs) ; un administrateur nommé gère les autres membres. */
const gerable = (m) => S.admin && m.id !== S.owner && m.id !== S.uid && (S.proprio || m.role !== 'admin');
function memberCard(m) {
  const d = S.demandes?.[m.id];
  return h('article.card.member', h('div.mem-h', avatar(m.id, 'lg'), h('div', h('b', m.nom + (m.id === S.uid ? ' (moi)' : '')), h('span.muted.small', roleLabel(m)), S.admin && d?.email ? h('span.muted.small.mono', d.email) : null),
    online(m.id) ? pill('en ligne', 'good') : null),
  gerable(m) ? h('div.mem-perms',
    h('div.seg.small', Object.entries(PRESETS).filter(([k]) => k !== 'admin' || S.proprio).map(([k, p]) => h('button' + (m.role === k ? '.on' : ''), { type: 'button', onclick: () => setRole(m, k) }, p.label))),
    PERMS.map(([k, l]) => h('label.check', h('input', { type: 'checkbox', checked: !!m.perm?.[k], onchange: (e) => setPerm(m, k, e.target.checked) }), l)),
    h('button.btn.sm.danger-ghost', { onclick: () => removeMember(m) }, ic('x'), 'Retirer de l’équipe')) : null);
}

async function accept(uid, d, role) {
  try {
    await put('dev/membres/' + uid, { nom: d.nom, role, perm: { ...PRESETS[role].perm }, t: TS() });
    if (d.refus) await put('dev/demandes/' + uid, { nom: d.nom, email: d.email || '', t: d.t || TS() });
    toast(`${prenom(uid) || d.nom} fait partie de l’équipe`, 'good');
  } catch (e) { toast(frError(e), 'bad'); }
}
async function refuse(uid, d) {
  if (!(await confirmBox(`Refuser l’accès à ${d.nom} ?`, { ok: 'Refuser', danger: true }))) return;
  await patch('dev/demandes/' + uid, { refus: true }).catch((e) => toast(frError(e), 'bad'));
}
const setRole = (m, role) => patch('dev/membres/' + m.id, { role, perm: { ...PRESETS[role].perm } }).then(() => toast(`${prenom(m.id)} : ${PRESETS[role].label.toLowerCase()}`)).catch((e) => toast(frError(e), 'bad'));
const setPerm = (m, k, on) => put(`dev/membres/${m.id}/perm/${k}`, on).catch((e) => toast(frError(e), 'bad'));
async function removeMember(m) {
  if (!(await confirmBox(`Retirer ${m.nom} de l’équipe ? Il ne pourra plus ouvrir l’appli. Ses rendus et messages restent.`, { ok: 'Retirer', danger: true }))) return;
  try {
    const d = S.demandes?.[m.id] || {};
    await put('dev/demandes/' + m.id, { nom: m.nom, email: d.email || '', t: d.t || TS(), refus: true });
    await del('dev/membres/' + m.id);
    toast(`${m.nom} a été retiré de l’équipe`);
  } catch (e) { toast(frError(e), 'bad'); }
}
