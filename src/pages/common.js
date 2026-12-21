/* Morceaux d'interface partagés par les pages. */
import { S, nom, prenom, colorOf, initials, online, categorie, categoriesList } from '../state.js';
import { h, ic, select, seg, toast, fill } from '../ui.js';
import { put, patch, TS, frError } from '../fb.js';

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

/* ---------- réactions emoji ----------
   Partout pareilles : chat, rendus, commentaires des rendus et des idées. Une par personne ; toucher la même la retire, une autre la remplace ;
   survol (souris) ou appui long (doigt) pour voir qui l'a mise. Rangées dans <chemin>/<uid> = clé ; les clés sont vérifiées par les règles (REACTION). */
export const REACTIONS = [['up', '👍', 'Pouce en l’air'], ['down', '👎', 'Pouce vers le bas'], ['coeur', '❤️', 'Cœur'], ['rire', '😂', 'Mort de rire'], ['pleure', '😢', 'Triste'], ['feu', '🔥', 'Feu'],
  ['bravo', '👏', 'Bravo'], ['ok', '✅', 'C’est bon'], ['hmm', '🤔', 'À réfléchir'], ['vu', '👀', 'Vu']];
const NB_ANCIENNES = 6; // les six du chat, seules acceptées par les anciennes règles
/* La seule bulle ouverte de la page : le choix d'une réaction, ou (qui = clé) les personnes qui ont mis celle-là.
   Gardée ici et non dans l'élément, qui est recréé à chaque nouveauté de la page. */
let ouverte = null, appuiLong = false, minuteur = 0;
const redessiner = (chemin) => document.querySelectorAll('.creacts').forEach((el) => { if (el.dataset.r === chemin) el.dessiner(); });
function ouvrir(o) { const avant = ouverte?.chemin; ouverte = o; if (avant && avant !== o?.chemin) redessiner(avant); if (o) redessiner(o.chemin); }
{
  /* en « capture », avant le bouton touché : le clic qui suit un appui long ne compte pas, et un clic ailleurs ferme la bulle */
  document.addEventListener('pointerdown', () => { appuiLong = false; }, true);
  for (const fin of ['pointerup', 'pointercancel']) document.addEventListener(fin, () => clearTimeout(minuteur), true); // sur la page : le bouton a pu être redessiné entre-temps
  document.addEventListener('click', (e) => {
    if (appuiLong) { appuiLong = false; e.preventDefault(); e.stopPropagation(); return; }
    if (ouverte && e.target.closest?.('.creacts')?.dataset.r !== ouverte.chemin) ouvrir(null);
  }, true);
}
/* La bulle s'ouvre au-dessus ; elle passe en dessous ou se décale si elle sortait de la fenêtre, de la liste du chat ou de l'écran. */
function placer(b) {
  if (!b.isConnected) return;
  const cadre = b.closest('.modal-body, .chat-list')?.getBoundingClientRect() || { top: 60, left: 0, right: document.documentElement.clientWidth };
  const r = b.getBoundingClientRect();
  if (r.top < cadre.top) b.classList.add('bas');
  const dx = r.left < cadre.left + 6 ? cadre.left + 6 - r.left : r.right > cadre.right - 6 ? cadre.right - 6 - r.right : 0;
  if (dx) b.style.transform = `translateX(${Math.round(dx)}px)`;
}
/* chemin : où ranger les réactions ; reac : { <uid>: clé } ; quoi : pour les lecteurs d'écran (« ce message ») ; chat : marchait déjà avec les anciennes règles.
   Tant que les nouvelles règles ne sont pas en ligne (S.regles.reactions), rien ne s'affiche hors du chat, qui garde ses six réactions. */
export function reactions(chemin, reac, { quoi = 'cet élément', chat = false } = {}) {
  if (!S.regles.reactions && !chat) return null;
  const R0 = reac || {}, moi = R0[S.uid], choix = S.regles.reactions ? REACTIONS : REACTIONS.slice(0, NB_ANCIENNES);
  const reagir = (k) => { ouvrir(null); put(`${chemin}/${S.uid}`, moi === k ? null : k).catch((e) => toast(frError(e), 'bad')); };
  const n = {}; for (const [u, k] of Object.entries(R0)) (n[k] ||= []).push(u);
  const noms = (k) => n[k].map((u) => (u === S.uid ? 'moi' : prenom(u))).join(', ');
  const el = h('div.creacts' + (chat ? '' : '.fixe'), { dataset: { r: chemin } });
  el.dessiner = () => {
    const o = ouverte?.chemin === chemin ? ouverte : null, qui = o?.qui && n[o.qui] ? REACTIONS.find(([k]) => k === o.qui) : null;
    const puces = REACTIONS.filter(([k]) => n[k]).map(([k, e]) => h('button.creac' + (moi === k ? '.on' : ''), {
      type: 'button', title: noms(k), 'aria-label': `${e} ${n[k].length} : ${noms(k)}`, 'aria-pressed': moi === k ? 'true' : 'false', onclick: () => reagir(k),
      onpointerdown: (e) => { clearTimeout(minuteur); if (e.pointerType !== 'mouse') minuteur = setTimeout(() => { appuiLong = true; ouvrir({ chemin, qui: k }); }, 450); },
      onpointerleave: () => clearTimeout(minuteur),
      oncontextmenu: (e) => { if (appuiLong || e.pointerType === 'touch') e.preventDefault(); }
    }, h('span', e), h('b', String(n[k].length))));
    const plus = h('button.cadd', { type: 'button', title: 'Réagir', 'aria-label': `Réagir à ${quoi}`, 'aria-expanded': o && !o.qui ? 'true' : 'false', onclick: () => ouvrir(o && !o.qui ? null : { chemin }) }, ic('smile'));
    const bulle = qui ? h('div.cpick.cqui', { role: 'status' }, h('span', qui[1]), noms(o.qui))
      : o && !o.qui ? h('div.cpick', { role: 'menu' }, choix.map(([k, e, l]) => h('button' + (moi === k ? '.on' : ''), { type: 'button', title: l, 'aria-label': l, role: 'menuitem', onclick: () => reagir(k) }, e))) : null;
    fill(el, puces, plus, bulle);
    if (bulle) { if (el.isConnected) placer(bulle); else requestAnimationFrame(() => placer(bulle)); }
  };
  el.dessiner();
  return el;
}
