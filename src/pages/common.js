/* Morceaux d'interface partagés par les pages. */
import { S, nom, colorOf, initials, online, jeuNom, jeuxList } from '../state.js';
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
export const jeuTag = (id) => (id && S.jeux?.[id] ? h('span.tag', { style: { '--c': S.jeux[id].couleur || '#888' } }, jeuNom(id)) : null);
export const jeuSelect = (value, withNone = 'Tous les jeux') => select([...(withNone ? [['', withNone]] : []), ...jeuxList().map((j) => [j.id, j.nom])], value || '');
export const back = (href, label) => h('a.back', { href }, ic('left'), label);
export const counter = (n, kind = '') => (n ? h('span.badge' + (kind ? '.' + kind : ''), String(n > 99 ? '99+' : n)) : null);
