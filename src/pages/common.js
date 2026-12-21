/* Morceaux d'interface partagés par les pages. */
import { S, nom, colorOf, initials, online, categorie, categoriesList } from '../state.js';
import { h, ic, select, seg, toast } from '../ui.js';
import { patch, TS, frError } from '../fb.js';

export function avatar(uid, size = '') {
  return h('span.av' + (size ? '.' + size : ''), { style: { background: colorOf(uid) }, title: nom(uid), 'aria-hidden': 'true' },
    initials(nom(uid)), online(uid) ? h('i.dot-on') : null);
}
export const who = (uid, extra) => h('span.who', avatar(uid, 'xs'), h('span.who-n', nom(uid)), extra ? h('small', extra) : null);

export function head(title, sub, ...actions) {
  return h('header.phead', h('div.phead-t', h('h1', title), sub ? h('p.sub', sub) : null), actions.filter(Boolean).length ? h('div.pactions', actions) : null);
}
export const card = (title, ...kids) => h('section.card', title ? h('h2.card-t', title) : null, ...kids);
/* Étiquette de couleur d'une catégorie (un jeu, ou « Appli admin ») et liste pour la choisir ou filtrer. */
export const jeuTag = (id) => { const c = categorie(id); return c ? h('span.tag', { style: { '--c': c.couleur || '#888' } }, c.nom) : null; };
export const jeuSelect = (value, withNone = 'Toutes les catégories') => select([...(withNone ? [['', withNone]] : []), ...categoriesList().map((j) => [j.id, j.nom])], value || '', { 'aria-label': 'Catégorie' });
export const back = (href, label) => h('a.back', { href }, ic('left'), label);
export const counter = (n, kind = '') => (n ? h('span.badge' + (kind ? '.' + kind : ''), String(n > 99 ? '99+' : n)) : null);

/* Barre de filtres commune à Tâches, Idées et bugs et Objectifs, toujours dans le même ordre :
   1) Catégorie, 2) État (En cours / Terminés / Archives), 3) le choix propre à la page s'il y en a un, puis à droite (tri…).
   Les choix sont retenus pendant la session, page par page. */
export const ETATS_FILTRE = [['cours', 'En cours'], ['finis', 'Terminés'], ['archives', 'Archives']];
const FKEY = 'dev-filtres';
const lireFiltres = () => { try { return JSON.parse(sessionStorage.getItem(FKEY) || '{}') || {}; } catch { return {}; } };
export function filtres(page, defauts = {}) {
  const F = { cat: '', etat: 'cours', ...defauts, ...(lireFiltres()[page] || {}) };
  const set = (k, v) => { F[k] = v; const t = lireFiltres(); t[page] = { ...F }; try { sessionStorage.setItem(FKEY, JSON.stringify(t)); } catch { /* stockage interdit */ } };
  return { F, set };
}
/* f : filtres(page) ; archives : proposer « Archives » (pas encore pour les idées) ;
   propre : { cle, options: [[valeur, libellé, nombre?]] } ; droite : élément placé à droite (tri). */
export function barreFiltres(f, { archives = true, propre = null, droite = null } = {}, redraw) {
  const etats = ETATS_FILTRE.filter(([k]) => archives || k !== 'archives');
  if (!etats.some(([k]) => k === f.F.etat)) f.F.etat = 'cours';
  const cat = jeuSelect(f.F.cat);
  /* catégorie choisie pas (encore) dans la liste : les jeux arrivent juste après l'ouverture de la page ; on la garde, sous son dernier nom connu */
  if (f.F.cat && cat.value !== f.F.cat) { cat.append(h('option', { value: f.F.cat }, f.F.catNom || '…')); cat.value = f.F.cat; }
  cat.onchange = () => { f.F.catNom = cat.selectedOptions[0]?.textContent || ''; f.set('cat', cat.value); redraw(); };
  const etat = seg(etats, f.F.etat, (v) => { f.set('etat', v); redraw(); });
  etat.setAttribute('aria-label', 'État');
  const choix = propre ? seg(propre.options, f.F[propre.cle], (v) => { f.set(propre.cle, v); redraw(); }) : null;
  return h('div.toolbar.filtres', { role: 'group', 'aria-label': 'Filtres' }, cat, etat, choix, droite ? h('div.f-droite', droite) : null);
}
/* Un élément est-il dans l'état choisi ? clos = terminé (tâche finie, idée réalisée ou écartée, mise à jour sortie). */
export const selonEtat = (etat, x, clos) => (etat === 'archives' ? !!x.archive : !x.archive && (etat === 'finis' ? !!clos : !clos));

/* Archiver / Désarchiver un élément clôturé (archive: true + archiveLe), au même endroit sur chaque fiche, pour les administrateurs.
   Rien n'est supprimé ni recompté : l'élément ne se voit plus que dans le filtre « Archives ».
   Sert aux tâches et aux mises à jour ; prévu aussi pour les idées et bugs, les MAJ et la R&D (même champ, même bouton). */
export function boutonArchive(path, x, clos, { petit = false } = {}) {
  if (!S.admin || (!x?.archive && !clos)) return null;
  const arch = !!x.archive;
  return h('button.btn.ghost.b-archive' + (petit ? '.sm' : ''), { type: 'button', title: arch ? 'Le remettre avec les éléments terminés' : 'Le ranger dans les archives (rien n’est supprimé)', onclick: async () => {
    try {
      await patch(path, arch ? { archive: null, archiveLe: null } : { archive: true, archiveLe: TS() });
      toast(arch ? 'Désarchivé' : 'Archivé : à retrouver dans le filtre « Archives »', 'good');
    } catch (e) { toast(frError(e), 'bad'); }
  } }, ic('archive'), arch ? 'Désarchiver' : 'Archiver');
}

/* Verrouillage : un élément clôturé (tâche terminée, mise à jour sortie) ou archivé ne se modifie plus dans l'appli
   tant qu'on ne change pas son statut. Les boutons de modification sont masqués ; ce cadenas l'indique.
   (Le même blocage dans les règles de la base viendra avec une prochaine PR.) */
export const verrouille = (x, clos) => !!clos || !!x?.archive;
export function cadenas(x) {
  const t = x?.archive ? (S.admin ? 'Archivé : désarchive-le pour le modifier' : 'Archivé') : S.admin ? 'Clôturé : rouvre-le pour le modifier' : 'Clôturé';
  return h('span.pill.plain.cadenas', { title: S.admin ? t : t + ' : plus de modification possible' }, ic('lock'), t);
}
