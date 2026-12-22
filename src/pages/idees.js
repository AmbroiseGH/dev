/* Idées et bugs de l'équipe : chacun propose ou signale (avec des captures), tout le monde peut soutenir,
   l'administrateur répond et change l'état. */
import { S, onState, can, nom, prenom, jeuxList, etatDe, groupeTache } from '../state.js';
import { put, patch, del, newKey, TS, frError } from '../fb.js';
import { h, ic, linkify, modal, confirmBox, toast, field, input, area, select, chips, empty, pill, ago, fill } from '../ui.js';
import { head, avatar, who, jeuTag, jeuSelect, filtres, barreFiltres, selonEtat, reactions } from './common.js';
import { picker, uploadAll, fileList, progressBar } from '../files.js';
import { nouveauVote } from './votes.js';

const ST = {
  idee: { nouveau: ['Nouvelle', 'warn'], retenu: ['Retenue', 'info'], en_cours: ['En cours', 'info'], fait: ['Réalisée', 'good'], refuse: ['Pas retenue', 'plain'] },
  bug: { nouveau: ['Nouveau', 'warn'], retenu: ['Confirmé', 'info'], en_cours: ['En cours', 'info'], fait: ['Corrigé', 'good'], refuse: ['Non retenu', 'plain'] }
};
const OPEN = ['nouveau', 'retenu', 'en_cours'];
/* Le filtre « Archives » des idées attend les règles de la base qui permettront d'écrire archive / archiveLe sur une idée (prochaine PR). */
const ARCHIVES_IDEES = false;
const appareil = () => {
  const u = navigator.userAgent, os = /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'autre';
  const br = /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'navigateur ?';
  return `${os} · ${br} · écran ${screen.width}×${screen.height}`;
};

export function render(view, [id]) {
  const f = filtres('idees', { type: 'tout', tri: 'recent' });
  const draw = () => {
    const { etat, type, tri, cat } = f.F;
    /* terminé : idée réalisée, bug corrigé, ou pas retenu. « Archives » viendra avec les règles qui permettront d'archiver une idée. */
    const dansEtat = (i) => selonEtat(etat, i, !OPEN.includes(i.statut));
    const base = Object.entries(S.idees || {}).map(([k, i]) => ({ id: k, ...i })).filter((i) => (!cat || i.jeu === cat) && dansEtat(i));
    const L = base.filter((i) => type === 'tout' || i.type === type);
    L.sort(tri === 'soutien' ? (a, b) => Object.keys(b.votes || {}).length - Object.keys(a.votes || {}).length || b.t - a.t : (a, b) => (b.t || 0) - (a.t || 0));
    const n = (t) => base.filter((i) => t === 'tout' || i.type === t).length;
    const fTri = select([['recent', 'Les plus récents'], ['soutien', 'Les plus soutenus']], tri, { 'aria-label': 'Trier' });
    fTri.onchange = () => { f.set('tri', fTri.value); draw(); };
    fill(view,
      head('Idées et bugs', 'Propose une idée pour nos jeux ou signale un problème : l’administrateur répond ici.',
        h('button.btn.ghost', { onclick: () => edit(null, 'bug') }, ic('bug'), 'Signaler un bug'), h('button.btn.primary', { onclick: () => edit(null, 'idee') }, ic('bulb'), 'Proposer une idée')),
      barreFiltres(f, { archives: ARCHIVES_IDEES, propre: { cle: 'type', options: [['tout', 'Tout', n('tout')], ['idee', 'Idées', n('idee')], ['bug', 'Bugs', n('bug')]] }, droite: fTri }, draw),
      L.length ? h('div.ideas', L.map(ideaCard)) : empty(type === 'bug' ? 'bug' : 'bulb', 'Rien ici', etat === 'cours' ? 'Sois le premier à proposer une idée ou à signaler un bug.' : ''));
  };
  const stop = onState((w) => { if (w.has('idees') || w.has('membres') || w.has('jeux')) { draw(); if (id && S.idees?.[id] && !opened) { opened = true; open(id); } } });
  let opened = false;
  draw();
  if (id && S.idees?.[id]) { opened = true; open(id); }
  if (S.admin) put(`dev/lu/${S.uid}/idees`, TS()).catch(() => {});
  return () => { stop(); if (S.admin) put(`dev/lu/${S.uid}/idees`, TS()).catch(() => {}); };
}

function ideaCard(i) {
  const votes = Object.keys(i.votes || {}), mine = !!i.votes?.[S.uid];
  const flous = Object.keys(i.flous || {}), flou = !!i.flous?.[S.uid];
  const st = ST[i.type]?.[i.statut] || ['?', ''];
  return h('article.card.idea' + (i.type === 'bug' ? '.bug' : ''),
    h('div.idea-side',
      h('button.idea-vote' + (mine ? '.on' : ''), { type: 'button', title: mine ? 'Retirer mon soutien' : 'Soutenir', 'aria-pressed': mine ? 'true' : 'false', onclick: () => vote(i, !mine) }, ic('thumb'), h('b', String(votes.length))),
      h('button.idea-vote.flou' + (flou ? '.on' : ''), { type: 'button', title: flou ? 'J’ai compris finalement' : 'Je n’ai pas tout compris', 'aria-label': 'Pas tout compris', 'aria-pressed': flou ? 'true' : 'false', onclick: () => pasCompris(i, !flou) }, ic('question'), h('b', String(flous.length)))),
    h('button.idea-main', { type: 'button', onclick: () => open(i.id) },
      h('div.idea-h', h('span.idea-k', ic(i.type === 'bug' ? 'bug' : 'bulb'), i.type === 'bug' ? 'Bug' : 'Idée'), jeuTag(i.jeu), pill(st[0], st[1])),
      h('b.idea-t', i.titre),
      i.texte ? h('p.idea-x', i.texte.length > 180 ? i.texte.slice(0, 180) + '…' : i.texte) : null,
      h('div.idea-f', avatar(i.par, 'xs'), h('span', `${prenom(i.par)} · ${ago(i.t)}`), i.pj ? h('span', ic('image'), String(Object.keys(i.pj).length)) : null, i.coms ? h('span', ic('chat'), String(Object.keys(i.coms).length)) : null, i.tache && S.taches?.[i.tache] ? h('span.idea-task', ic('tasks'), S.taches[i.tache].titre) : null, i.rep ? h('span.idea-rep', ic('chat'), 'Réponse de l’administrateur') : null)));
}
const pasCompris = (i, on) => put(`dev/idees/${i.id}/flous/${S.uid}`, on ? true : null)
  .then(() => { if (on) toast(i.par === S.uid ? 'Noté' : `${prenom(i.par)} verra qu’il faut préciser`); }).catch((e) => toast(frError(e), 'bad'));
const vote = (i, on) => put(`dev/idees/${i.id}/votes/${S.uid}`, on ? true : null).catch((e) => toast(frError(e), 'bad'));

function open(id) {
  const i = S.idees?.[id]; if (!i) return;
  const st = ST[i.type]?.[i.statut] || ['?', ''];
  const parts = [
    h('div.idea-h', h('span.idea-k', ic(i.type === 'bug' ? 'bug' : 'bulb'), i.type === 'bug' ? 'Bug' : 'Idée'), jeuTag(i.jeu), pill(st[0], st[1])),
    h('div.idea-f', who(i.par), h('span.muted', ago(i.t))),
    i.texte ? h('div.fb-txt', { html: linkify(i.texte) }) : null,
    i.type === 'bug' && (i.version || i.appareil) ? h('p.muted.small', ic('info'), [i.version, i.appareil].filter(Boolean).join(' · ')) : null,
    i.tache ? h('p.idea-tache', ic('tasks'), 'Répond à la tâche ', S.taches?.[i.tache] ? h('a', { href: '#/taches/' + i.tache }, S.taches[i.tache].titre) : h('span.muted', '(supprimée)')) : null,
    fileList(i.pj),
    h('p.muted.small', `${Object.keys(i.votes || {}).length} soutien(s)${Object.keys(i.votes || {}).length ? ' : ' + Object.keys(i.votes).map(prenom).join(', ') : ''}`),
    Object.keys(i.flous || {}).length ? h('p.idea-flou', ic('question'), `Pas tout compris : ${Object.keys(i.flous).map(prenom).join(', ')}.${i.par === S.uid && i.statut === 'nouveau' ? ' Tu peux préciser ton texte avec « Modifier ».' : ''}`) : null,
    i.rep && !S.admin ? h('div.msg.avis.ok', h('div.msg-h', h('b', 'Réponse de l’administrateur')), h('div.msg-b', { html: linkify(i.rep) })) : null
  ];
  const coms = commentaires(id);
  parts.push(coms);
  const stopC = onState((w) => { if (w.has('idees') || w.has('regles') || w.has('membres')) coms.maj(); });
  let fSt, fRep;
  if (S.admin) {
    fSt = select(Object.entries(ST[i.type]).map(([k, [l]]) => [k, l]), i.statut);
    fRep = area({ value: i.rep || '', rows: 3, maxlength: 4000, placeholder: 'Ta réponse (visible par toute l’équipe)' });
    parts.push(h('div.form.admin-box', h('h3', ic('key'), 'Administrateur'), h('div.form-2', field('État', fSt)), field('Réponse', fRep)));
  }
  const actions = [];
  if (S.admin || (i.par === S.uid && i.statut === 'nouveau')) actions.push({ label: 'Supprimer', kind: 'danger-ghost', icon: 'trash', onClick: async () => {
    if (!(await confirmBox('Supprimer définitivement ?', { ok: 'Supprimer', danger: true }))) return false;
    await del('dev/idees/' + id); for (const f of Object.keys(i.pj || {})) await del('dev/pj/' + f).catch(() => {});
    toast('Supprimé'); if (location.hash.includes(id)) location.hash = '#/idees';
  } });
  if (i.par === S.uid && i.statut === 'nouveau') actions.push({ label: 'Modifier', kind: 'ghost', icon: 'edit', onClick: () => { setTimeout(() => edit(id, i.type), 180); } });
  actions.push({ label: 'Soumettre au vote', kind: 'ghost', icon: 'vote', onClick: () => { setTimeout(() => nouveauVote({ idee: id }), 180); } });
  if (S.admin) actions.push({ label: 'Enregistrer', kind: 'primary', onClick: async () => { await patch('dev/idees/' + id, { statut: fSt.value, rep: fRep.value.trim() || null }); toast('Enregistré', 'good'); } });
  else actions.push({ label: 'Fermer', kind: 'ghost' });
  modal({ title: i.titre, wide: true, body: h('div.idea-open', parts), actions, onClose: () => { stopC(); if (location.hash !== '#/idees') history.replaceState(null, '', '#/idees'); } });
}

/* Commentaires sous une idée : chacun écrit quelques mots ou réagit d'un emoji (supprimer : l'auteur du commentaire ou l'administrateur).
   el.maj() redessine la liste seulement : ce qu'on est en train d'écrire reste en place. */
function commentaires(id) {
  const f = area({ rows: 2, maxlength: 2000, placeholder: 'Ton commentaire…', 'aria-label': 'Ton commentaire' });
  const send = h('button.btn.primary.sm', { type: 'button', onclick: async () => {
    const texte = f.value.trim(); if (!texte) return;
    send.disabled = true; f.value = '';
    try { await put(`dev/idees/${id}/coms/${newKey(`dev/idees/${id}/coms`)}`, { par: S.uid, texte, t: TS() }); }
    catch (e) { f.value = texte; toast(frError(e), 'bad'); } finally { send.disabled = false; }
  } }, ic('send'), 'Commenter');
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click(); });
  const titre = h('span'), liste = h('div');
  const el = h('section.coms', h('h3.sub-t', ic('chat'), titre), liste, can('idees') ? h('div.com-new', f, send) : null);
  el.maj = () => {
    const L = Object.entries(S.idees?.[id]?.coms || {}).map(([cid, c]) => ({ cid, ...c })).sort((a, b) => (a.t || 0) - (b.t || 0));
    titre.textContent = L.length ? `Commentaires (${L.length})` : 'Commentaires';
    fill(liste, L.length ? h('div.com-list', L.map((c) => h('div.com', avatar(c.par, 'xs'), h('div.com-b', h('div.com-h', h('b', prenom(c.par)), h('small', ago(c.t)),
      c.par === S.uid || S.admin ? h('button.icon-btn.sm', { type: 'button', title: 'Supprimer', 'aria-label': 'Supprimer ce commentaire', onclick: async () => { if (await confirmBox('Supprimer ce commentaire ?', { ok: 'Supprimer', danger: true })) del(`dev/idees/${id}/coms/${c.cid}`).catch((e) => toast(frError(e), 'bad')); } }, ic('trash')) : null),
      h('div.com-t', { html: linkify(c.texte) }),
      reactions(`dev/idees/${id}/coms/${c.cid}/reac`, c.reac, { quoi: 'ce commentaire' }))))) : h('p.muted.small', 'Pas encore de commentaire. Réagis, pose une question, propose une variante…'));
  };
  el.maj();
  return el;
}

/* Tâches auxquelles je peux répondre par une fiche idée : confiées à moi, pas clôturées (terminées, archivées) ni validées. */
const mesTaches = () => Object.entries(S.taches || {}).filter(([, t]) => t.pour?.[S.uid] && !t.fini && !t.archive && groupeTache(t) !== 'fini' && etatDe(t, S.uid) !== 'valide').map(([id, t]) => [id, t.titre]);

/* Ouvert aussi depuis une tâche (« Rendre une fiche idée ») : la fiche y apparaît alors comme rendu. */
export function nouvelleIdee({ tache = '', type = 'idee' } = {}) { edit(null, type, tache); }

function edit(id, type0, tache0 = '') {
  const i = id ? S.idees[id] : { type: type0, titre: '', texte: '', jeu: (tache0 && S.taches?.[tache0]?.jeu) || jeuxList()[0]?.id || '' };
  let type = i.type;
  const fType = id ? null : chips([['idee', 'Une idée', 'bulb'], ['bug', 'Un bug', 'bug']], [type], { single: true });
  const fTitre = input({ value: i.titre, maxlength: 160 });
  const fTexte = area({ value: i.texte || '', rows: 5, maxlength: 6000 });
  const fJeu = jeuSelect(i.jeu, 'Aucune catégorie en particulier');
  const fVer = select([['Version promo', 'Version promo'], ['Beta Environment', 'Beta Environment'], ['Autre', 'Autre']], i.version || 'Version promo');
  const fApp = input({ value: i.appareil || appareil(), maxlength: 200 });
  const pick = id ? null : picker({ accept: 'image/*', label: 'Ajouter des captures d’écran', max: 4 });
  const bar = progressBar(); bar.hidden = true;
  const bugBox = h('div.form-2', field('Version', fVer), field('Appareil', fApp));
  const taches = id ? [] : mesTaches();
  const fTache = taches.length ? select([['', 'Aucune'], ...taches], tache0) : null;
  const sync = () => {
    bugBox.hidden = type !== 'bug';
    fTitre.placeholder = type === 'bug' ? 'Ex. : le coffre ne s’ouvre plus sur iPhone' : 'Ex. : un mode deux joueurs';
    fTexte.placeholder = type === 'bug' ? 'Ce qui se passe, et comment le refaire (étape par étape)' : 'Explique ton idée';
  };
  fType?.addEventListener('change', () => { type = fType.values()[0] || type; sync(); });
  sync();
  modal({ title: id ? 'Modifier' : 'Proposer ou signaler', wide: true, body: h('div.form', fType ? h('div.field', h('span.lab', 'C’est…'), fType) : null, field('Titre', fTitre), field('Détails', fTexte), field('Catégorie', fJeu), fTache ? field('Répond à une de mes tâches', fTache) : null, bugBox, pick ? h('div.field', h('span.lab', 'Captures'), pick.el) : null, bar), actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: id ? 'Enregistrer' : 'Envoyer', kind: 'primary', onClick: async () => {
      const titre = fTitre.value.trim(); if (!titre) throw new Error('Donne un titre.');
      if (id) {
        const texte = fTexte.value.trim(), avant = S.idees?.[id] || {}, precise = (titre !== avant.titre || texte !== (avant.texte || '')) && avant.flous;
        await patch('dev/idees/' + id, precise ? { titre, texte, flous: null } : { titre, texte });
        toast(precise ? 'Modifié : les « ? » sont remis à zéro' : 'Modifié', 'good'); return;
      }
      if (!can('idees')) throw new Error('Tu n’as pas la permission de proposer des idées.');
      const files = pick.files(); bar.hidden = !files.length;
      const pj = files.length ? await uploadAll(files, { compress: true, bar: bar.set }) : null;
      const d = { type, titre, par: S.uid, t: TS(), statut: 'nouveau' };
      const texte = fTexte.value.trim(); if (texte) d.texte = texte;
      if (fJeu.value) d.jeu = fJeu.value;
      if (type === 'bug') { d.version = fVer.value; d.appareil = fApp.value.trim().slice(0, 200); }
      if (pj) d.pj = pj;
      const tache = fTache?.value || '';
      if (tache) d.tache = tache;
      const iid = newKey('dev/idees');
      await put('dev/idees/' + iid, d);
      if (tache) {
        await put(`dev/rendus/${tache}/${newKey('dev/rendus/' + tache)}`, { par: S.uid, type: 'envoi', t: TS(), idee: iid, texte: titre });
        await put(`dev/taches/${tache}/suivi/${S.uid}`, { etat: 'rendu', t: TS() });
        toast('Fiche envoyée : elle est dans la boîte à idées et rendue dans ta tâche', 'good'); return;
      }
      toast(type === 'bug' ? 'Bug signalé, merci !' : 'Idée envoyée, merci !', 'good');
    } }
  ] });
}
