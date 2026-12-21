/* L'état partagé de l'appli : qui est connecté, l'équipe, les jeux, les tâches… tenus à jour en direct par main.js. */
export const S = {
  user: null, uid: '', admin: false, proprio: false, me: null, owner: null,
  membres: {}, jeux: {}, taches: {}, majs: {}, demandes: {}, presence: {}, lu: {}, chat: {}, idees: {}, activite: {}, votes: {}, activiteLocale: null,
  regles: {}, // nouveautés déjà permises par les règles en ligne (reactions), vérifiées par suiviRegles() dans main.js
  comsRendus: {} // commentaires des rendus des tâches qui me sont confiées : <tâche> → <rendu> → <id> (badge de l'onglet Tâches)
};
/* Commentaires de rendus pas encore lus sur une tâche (écrits par d'autres après ma dernière visite : dev/lu/<moi>/cr-<tâche>). */
export const luComs = (tid) => S.lu?.['cr-' + tid] || 0;
export function comsNonLus(tid, coms = S.comsRendus?.[tid]) {
  const lu = luComs(tid); let n = 0;
  for (const R of Object.values(coms || {})) for (const c of Object.values(R || {})) if (c?.par && c.par !== S.uid && (c.t || 0) > lu) n++;
  return n;
}

const subs = new Set();
/* Une page s'abonne aux changements (re-dessin) ; renvoie la fonction de désabonnement. */
export const onState = (f) => { subs.add(f); return () => subs.delete(f); };
let pending = new Set(), timer = 0;
export function emit(what) {
  pending.add(what);
  if (timer) return;
  timer = requestAnimationFrame(() => { const w = pending; pending = new Set(); timer = 0; for (const f of [...subs]) { try { f(w); } catch (e) { console.error(e); } } });
}

/* Permissions : l'administrateur peut tout ; les autres selon ce qu'il leur a donné. */
export const PERMS = [
  ['stats', 'Statistiques des joueurs'],
  ['retours', 'Retours du formulaire et photos'],
  ['idees', 'Idées et bugs'],
  ['chat', 'Chat']
];
export const PRESETS = {
  admin: { label: 'Administrateur', perm: { stats: true, retours: true, idees: true, chat: true } },
  collab: { label: 'Collaborateur', perm: { stats: true, retours: true, idees: true, chat: true } },
  invite: { label: 'Invité', perm: { stats: false, retours: false, idees: true, chat: true } }
};
export const can = (p) => S.admin || S.me?.perm?.[p] === true;
export const roleLabel = (m) => (m?.id && m.id === S.owner ? 'Administrateur (créateur)' : PRESETS[m?.role]?.label || 'Collaborateur');

export const nom = (uid) => S.membres[uid]?.nom || (uid === S.uid ? S.me?.nom : '') || 'Ancien membre';
export const prenom = (uid) => nom(uid).split(/\s+/)[0];
export const online = (uid) => !!S.presence[uid];

const COLORS = ['#e8692c', '#2f6fd6', '#1a8f4a', '#9b51e0', '#d64570', '#0e9aa7', '#b7791f', '#5b6b7a', '#c2410c', '#4f46e5'];
export function colorOf(uid) {
  const c = S.membres[uid]?.couleur; if (c) return c;
  let x = 0; for (const ch of String(uid)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[x % COLORS.length];
}
export const PALETTE = COLORS;
export const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';

/* Jeux triés, et leur nom court. */
export const jeuxList = () => Object.entries(S.jeux || {}).filter(([id]) => id !== CAT_DEV.id).map(([id, j]) => ({ id, ...j })).sort((a, b) => (a.ordre ?? 99) - (b.ordre ?? 99) || String(a.nom).localeCompare(b.nom));
/* Catégorie fixe « Appli admin » (le travail sur l'appli Dev elle-même) : pas de fiche dans la page Jeux ni de lien « Jouer »,
   mais proposée partout où l'on choisit ou filtre un jeu (tâches, objectifs, idées et bugs). */
export const CAT_DEV = { id: 'dev', nom: 'Appli admin', couleur: '#7c4dcc' };
export const categoriesList = () => [...jeuxList(), CAT_DEV];
export const categorie = (id) => (id === CAT_DEV.id ? CAT_DEV : id && S.jeux?.[id] ? { id, ...S.jeux[id] } : null);
export const jeuNom = (id) => categorie(id)?.nom || '';
export const membresList = () => Object.entries(S.membres || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => (b.role === 'admin') - (a.role === 'admin') || String(a.nom).localeCompare(b.nom, 'fr'));

/* État d'une tâche pour une personne et pour l'ensemble. */
export const ETATS = {
  a_faire: ['À faire', ''], en_cours: ['En cours', 'info'], rendu: ['Rendu, à vérifier', 'warn'],
  a_revoir: ['À revoir', 'bad'], valide: ['Validé', 'good']
};
export const etatDe = (t, uid) => t?.suivi?.[uid]?.etat || 'a_faire';
export function groupeTache(t) {
  const pour = Object.keys(t.pour || {});
  /* rouverte : un administrateur l'a rouverte pour la modifier ; le travail validé de chacun reste validé */
  if (t.fini || (!t.rouverte && pour.length && pour.every((u) => etatDe(t, u) === 'valide'))) return 'fini';
  if (pour.some((u) => etatDe(t, u) === 'rendu')) return 'rendu';
  if (pour.some((u) => etatDe(t, u) === 'a_revoir')) return 'a_revoir';
  return 'ouvert';
}
