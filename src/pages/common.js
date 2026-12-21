/* Morceaux d'interface partagés par les pages. */
import { S, nom, colorOf, initials, online, categorie, categoriesList } from '../state.js';
import { h, ic, select } from '../ui.js';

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
