/* Votes d'équipe (onglet Équipe) : chacun lance un vote (choix entre quelques réponses) ou un sondage ouvert
   (réponses écrites) pour qu'on se mette d'accord sur une modification ou une idée. Chaque membre vote une fois
   (il peut changer d'avis tant que c'est ouvert) et peut ajouter un mot ; l'auteur ou l'administrateur clôt ou supprime. */
import { S, can, prenom, membresList } from '../state.js';
import { put, del, newKey, TS, frError } from '../fb.js';
import { h, ic, TEXTE, linkify, modal, confirmBox, toast, field, input, area, select, seg, pill, ago, plural } from '../ui.js';
import { avatar, who, card } from './common.js';

const brouillons = {}; // textes en cours de frappe, gardés quand la page se redessine
let ouverts = null; // « Votes terminés » déplié (par défaut : seulement s'il n'y a plus de vote ouvert)

export const votesList = () => Object.entries(S.votes || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.t || 0) - (a.t || 0));
/* Votes ouverts où je n'ai encore rien dit (pastille de l'onglet Équipe). */
export const votesEnAttente = () => votesList().filter((v) => !v.clos && v.par !== S.uid && !v.voix?.[S.uid] && !v.reponses?.[S.uid]).length;

export function votesSection() {
  const L = votesList(), open = L.filter((v) => !v.clos), done = L.filter((v) => v.clos);
  return h('section.votes',
    h('div.votes-h', h('h2.card-t', ic('vote'), 'Votes et sondages'), h('button.btn.primary#btnVote', { type: 'button', onclick: () => nouveauVote() }, ic('plus'), 'Lancer un vote')),
    !L.length ? h('p.muted.votes-vide', 'Une modification ou une idée à décider ensemble ? Lance un vote (chacun choisit une réponse) ou un sondage ouvert (chacun répond par écrit).') : null,
    open.map(voteCard),
    done.length ? h('details.votes-finis', { open: ouverts ?? !open.length, ontoggle: (e) => { ouverts = e.target.open; } }, h('summary', `Votes terminés (${done.length})`), done.map(voteCard)) : null);
}

function voteCard(v) {
  const membres = membresList(), n = membres.length;
  const repondu = new Set([...Object.keys(v.voix || {}), ...Object.keys(v.reponses || {})]);
  const peutGerer = S.admin || v.par === S.uid;
  const idee = v.idee && S.idees?.[v.idee];
  return h('article.card.vote' + (v.clos ? '.clos' : ''), { 'data-vote': v.id },
    h('div.vote-top', pill(v.type === 'ouvert' ? 'Sondage ouvert' : 'Vote', 'info'), v.clos ? pill('Terminé', 'plain') : pill('Ouvert', 'good'),
      h('span.muted.small', `${plural(repondu.size, 'réponse', 'réponses')} sur ${n}`)),
    h('h3.vote-t', v.titre),
    h('div.idea-f', who(v.par), h('span.muted', ago(v.t))),
    v.texte ? h('div.fb-txt', { html: linkify(v.texte) }) : null,
    v.idee ? h('p.idea-tache', ic('bulb'), 'À propos de l’idée ', idee ? h('a', { href: '#/idees/' + v.idee }, idee.titre) : h('span.muted', can('idees') ? '(supprimée)' : '(dans la boîte à idées)')) : null,
    v.type !== 'ouvert' ? choix(v) : null,
    reponses(v),
    !v.clos ? monMot(v) : null,
    !v.clos && n > 1 ? h('p.muted.small.vote-attente', repondu.size >= n ? 'Tout le monde a répondu.' : 'Pas encore répondu : ' + membres.filter((m) => !repondu.has(m.id)).map((m) => prenom(m.id)).join(', ') + '.') : null,
    peutGerer ? h('div.vote-acts',
      h('button.btn.sm.ghost', { type: 'button', onclick: () => clore(v) }, ic(v.clos ? 'refresh' : 'lock'), v.clos ? 'Rouvrir' : 'Clore le vote'),
      h('button.btn.sm.danger-ghost', { type: 'button', onclick: () => supprimer(v) }, ic('trash'), 'Supprimer')) : null);
}

/* Les réponses proposées, avec qui les a choisies ; un appui choisit, un second appui retire mon choix. */
function choix(v) {
  const opts = Object.entries(v.options || {}).sort(([a], [b]) => a.localeCompare(b));
  const voix = Object.entries(v.voix || {});
  const total = voix.length, max = Math.max(0, ...opts.map(([k]) => voix.filter(([, o]) => o === k).length));
  return h('div.vote-opts', { role: 'group', 'aria-label': 'Réponses' }, opts.map(([k, label]) => {
    const qui = voix.filter(([, o]) => o === k).map(([u]) => u), mien = v.voix?.[S.uid] === k;
    const part = total ? qui.length / total : 0;
    return h('button.vote-opt' + (mien ? '.on' : '') + (v.clos && qui.length && qui.length === max ? '.top' : ''), {
      type: 'button', disabled: !!v.clos, 'aria-pressed': mien ? 'true' : 'false', style: { '--p': (part * 100).toFixed(1) + '%' },
      onclick: () => put(`dev/votes/${v.id}/voix/${S.uid}`, mien ? null : k).catch((e) => toast(frError(e), 'bad'))
    }, h('span.vote-bar'), h('span.vote-l', mien ? ic('check') : null, label),
    h('span.vote-who', qui.slice(0, 6).map((u) => avatar(u, 'xs')), qui.length > 6 ? h('small', '+' + (qui.length - 6)) : null),
    h('b.vote-n', String(qui.length)));
  }));
}

function reponses(v) {
  const R = Object.entries(v.reponses || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  if (!R.length) return v.type === 'ouvert' && v.clos ? h('p.muted.small', 'Personne n’a répondu.') : null;
  return h('div.com-list.vote-reps', R.map(([u, r]) => h('div.com', avatar(u, 'xs'),
    h('div.com-b', h('div.com-h', h('b', prenom(u)), h('span.muted.small', ago(r.t)), v.voix?.[u] && v.options?.[v.voix[u]] ? pill(v.options[v.voix[u]], 'plain') : null,
      u === S.uid && !v.clos ? h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Retirer ma réponse', title: 'Retirer ma réponse', onclick: () => put(`dev/votes/${v.id}/reponses/${S.uid}`, null).catch((e) => toast(frError(e), 'bad')) }, ic('trash')) : null),
    h('div.com-t', { html: linkify(r.texte) })))));
}

/* Ma réponse écrite : obligatoire dans un sondage ouvert, facultative dans un vote (pour expliquer son choix). */
function monMot(v) {
  const mine = v.reponses?.[S.uid];
  const key = v.id;
  const box = area({ rows: 2, maxlength: 1000, placeholder: v.type === 'ouvert' ? (mine ? 'Modifier ma réponse' : 'Ta réponse') : (mine ? 'Modifier mon mot' : 'Un mot pour expliquer ton choix (facultatif)'), 'aria-label': v.type === 'ouvert' ? 'Ta réponse' : 'Ton mot' });
  box.value = brouillons[key] ?? '';
  box.addEventListener('input', () => { brouillons[key] = box.value; });
  const send = h('button.btn.sm.primary', { type: 'button', onclick: async () => {
    const texte = box.value.trim(); if (!texte) { box.focus(); return; }
    send.disabled = true; delete brouillons[key]; box.value = '';
    try { await put(`dev/votes/${v.id}/reponses/${S.uid}`, { texte, t: TS() }); toast(mine ? 'Réponse modifiée' : 'Réponse envoyée', 'good'); }
    catch (e) { brouillons[key] = texte; box.value = texte; toast(frError(e), 'bad'); }
    finally { send.disabled = false; }
  } }, ic('send'), mine ? 'Remplacer' : 'Répondre');
  return h('div.vote-mot', box, send);
}

async function clore(v) {
  try { await put(`dev/votes/${v.id}/clos`, v.clos ? null : TS()); toast(v.clos ? 'Vote rouvert' : 'Vote terminé', 'good'); }
  catch (e) { toast(frError(e), 'bad'); }
}
async function supprimer(v) {
  if (!(await confirmBox(`Supprimer le vote « ${v.titre} » et toutes ses réponses ?`, { ok: 'Supprimer', danger: true }))) return;
  try { await del('dev/votes/' + v.id); toast('Vote supprimé'); } catch (e) { toast(frError(e), 'bad'); }
}

/* Fenêtre « Lancer un vote » (aussi depuis une idée : `idee` pré-choisie). */
export function nouveauVote({ idee = '' } = {}) {
  let type = 'choix';
  const fType = seg([['choix', 'Vote : on choisit une réponse'], ['ouvert', 'Sondage ouvert : on répond par écrit']], type, (t) => { type = t; sync(); });
  const fTitre = input({ maxlength: 160, placeholder: idee && S.idees?.[idee] ? `On fait « ${S.idees[idee].titre} » ?` : 'Ex. : on ajoute un mode nuit au jeu ?' });
  const fTexte = area({ rows: 3, maxlength: 3000, placeholder: 'Explique la modification ou l’idée, et ce qu’il faut décider (facultatif)' });
  const idees = can('idees') ? Object.entries(S.idees || {}).filter(([, i]) => i.statut !== 'refuse').sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).map(([k, i]) => [k, (i.type === 'bug' ? 'Bug : ' : '') + i.titre]) : [];
  const fIdee = idees.length ? select([['', 'Aucune'], ...idees], idee) : null;
  const optBox = h('div.vote-edit-opts');
  let opts = ['Pour', 'Contre', 'Sans avis'];
  const drawOpts = () => {
    optBox.replaceChildren(...opts.map((o, i) => h('div.vote-edit-opt',
      h('input', { type: 'text', ...TEXTE, value: o, maxlength: 80, 'aria-label': `Réponse ${i + 1}`, oninput: (e) => { opts[i] = e.target.value; } }),
      opts.length > 2 ? h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Retirer cette réponse', onclick: () => { opts.splice(i, 1); drawOpts(); } }, ic('x')) : null)),
    opts.length < 6 ? h('button.btn.sm.ghost', { type: 'button', onclick: () => { opts.push(''); drawOpts(); optBox.querySelectorAll('input')[opts.length - 1]?.focus(); } }, ic('plus'), 'Ajouter une réponse') : null);
  };
  drawOpts();
  const optField = h('div.field', h('span.lab', 'Les réponses possibles (2 à 6)'), optBox);
  const sync = () => { optField.hidden = type !== 'choix'; };
  sync();
  modal({ title: 'Lancer un vote', wide: true, body: h('div.form', h('div.field', h('span.lab', 'Type'), fType), field('La question', fTitre), field('Détails', fTexte), fIdee ? field('À propos d’une idée de la boîte à idées', fIdee) : null, optField,
    h('p.muted.small', ic('info'), 'Toute l’équipe voit qui a voté quoi. Tu pourras clore le vote quand vous serez d’accord.')), actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: 'Lancer', kind: 'primary', icon: 'vote', onClick: async () => {
      const titre = fTitre.value.trim(); if (!titre) throw new Error('Écris la question.');
      const v = { par: S.uid, titre, type, t: TS() };
      const texte = fTexte.value.trim(); if (texte) v.texte = texte;
      if (fIdee?.value) v.idee = fIdee.value;
      if (type === 'choix') {
        const propres = opts.map((o) => o.trim()).filter(Boolean);
        if (propres.length < 2) throw new Error('Il faut au moins deux réponses.');
        if (new Set(propres.map((o) => o.toLowerCase())).size !== propres.length) throw new Error('Deux réponses sont identiques.');
        v.options = Object.fromEntries(propres.map((o, i) => ['o' + (i + 1), o]));
      }
      const id = newKey('dev/votes');
      await put('dev/votes/' + id, v).catch((e) => { throw new Error(frError(e)); });
      toast('Vote lancé : toute l’équipe peut répondre', 'good');
      if (!location.hash.startsWith('#/equipe')) location.hash = '#/equipe';
    } }] });
}
