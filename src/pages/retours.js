/* Retours du « Formulaire Clash of Cab's » : avis, idées, bugs et trombinoscope (photos).
   Données écrites par le formulaire : fb/<id> (avis), tr/<id> (fiche photo), trt/<id>/<i> (vignettes), trp/<id>/<i> (photos).
   Promesse du formulaire : un avis anonyme n'a ni nom ni heure, et n'est jamais rapproché du trombinoscope.
   tr/<id>.gone : photos effacées une fois le personnage dessiné (la fiche reste) ; tr/<id>.lg : version des autorisations acceptée.
   ret/<id> : demandes d'un joueur sur ses données (réponse promise sous un mois), lues par l'administrateur seulement. */
import { watch, val } from '../fb.js';
import { S } from '../state.js';
import { SITE } from '../config.js';
import { h, ic, linkify, seg, modal, input, empty, toast, plural, fill } from '../ui.js';
import { head } from './common.js';

const PLAYED = { oui: ['A joué', 'good'], essaye: ['A essayé', 'info'], non: ['N’a pas joué', 'plain'] };
const thumbs = new Map();
const thumbOf = (id, i = 0) => { const k = id + '/' + i; if (!thumbs.has(k)) thumbs.set(k, val(`trt/${id}/${i}`).catch(() => null)); return thumbs.get(k); };
const isImg = (s) => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,');
export const ADMIN_FORM = SITE + '/clashofcabs/formulaire/admin.html';
const WHAT = { perso: ['Retirer son personnage', 'user'], avis: ['Effacer ses réponses signées', 'trash'], autre: ['Autre demande', 'info'] };
const longDay = (t, utc) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', ...(utc ? { timeZone: 'UTC' } : {}) });
const lgDay = (lg) => (/^\d{4}-\d{2}-\d{2}$/.test(lg || '') ? longDay(lg + 'T12:00:00Z', true) : lg);
/* Réponse promise « au plus tard sous un mois » : même jour, le mois suivant. */
export const limite = (t) => { const d = new Date(t); d.setMonth(d.getMonth() + 1); return d.getTime(); };
export const aTraiter = (ret) => Object.values(ret || {}).filter((r) => r && r.name && !r.done);

export function render(view, [first] = []) {
  let fb = null, tr = null, ret = S.admin ? null : {}, tab = ['avis', 'idees', 'bugs', 'trombi', ...(S.admin ? ['ret'] : [])].includes(first) ? first : 'avis', filtre = 'tous', q = '';
  const stops = [];
  const body = h('div');
  const search = input({ type: 'search', placeholder: 'Rechercher un mot, un prénom…', oninput: () => { q = search.value.trim().toLowerCase(); draw(); } });
  fill(view, head('Retours du formulaire', 'Ce que les joueurs ont répondu au Formulaire Clash of Cab’s.'), body);

  const day = (f) => (f.t ? longDay(f.t, f.anon) : 'date inconnue');
  const match = (...xs) => !q || xs.some((x) => String(x || '').toLowerCase().includes(q));

  function draw() {
    if (fb === null || tr === null || ret === null) { fill(body, h('div.loading', h('span.spin'))); return; }
    const F = Object.entries(fb).map(([id, f]) => ({ id, ...f })).filter((f) => f && f.played).sort((a, b) => (b.t || 0) - (a.t || 0) || a.id.localeCompare(b.id));
    const T = Object.entries(tr).map(([id, t]) => ({ id, ...t })).filter((t) => t && t.name).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const notes = F.filter((f) => typeof f.note === 'number').map((f) => f.note);
    const avg = notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 0;
    const played = F.filter((f) => f.played === 'oui').length;
    const withIdeas = F.filter((f) => f.idees?.trim()), withBugs = F.filter((f) => f.bugs?.trim());
    const dist = Array.from({ length: 11 }, (_, n) => notes.filter((x) => x === n).length), dmax = Math.max(1, ...dist);

    const tiles = h('div.tiles',
      h('div.tile', h('b', String(F.length)), h('span', 'réponses')),
      h('div.tile.hero', h('b', avg ? avg.toFixed(1).replace('.', ',') : '–'), h('span', `note moyenne sur 10 (${notes.length} note${notes.length > 1 ? 's' : ''})`)),
      h('div.tile', h('b', `${F.length ? Math.round((100 * played) / F.length) : 0} %`), h('span', `ont joué (${played})`)),
      h('div.tile', h('b', String(withIdeas.length)), h('span', 'avec des idées')),
      h('div.tile', h('b', String(withBugs.length)), h('span', 'avec des bugs')),
      h('div.tile', h('b', String(T.length)), h('span', 'fiches photo')));
    const R = Object.entries(ret || {}).map(([id, r]) => ({ id, ...r })).filter((r) => r && r.name).sort((a, b) => !!a.done - !!b.done || (a.t || 0) - (b.t || 0));
    const open = R.filter((r) => !r.done);
    const distEl = notes.length ? h('section.card', h('h2.card-t', 'Les notes'), h('div.notes', dist.map((n, i) => h('div.nt', { title: `${i}/10 : ${n} note(s)` }, h('span.nt-v', n ? String(n) : ''), h('i', { style: { height: Math.round((n / dmax) * 100) + '%' } }), h('span.nt-l', String(i)))))) : null;

    const tabs = seg([['avis', 'Avis', F.length], ['idees', 'Idées', withIdeas.length], ['bugs', 'Bugs', withBugs.length], ['trombi', 'Trombinoscope', T.length], ...(S.admin ? [['ret', 'Demandes', open.length || '']] : [])], tab, (v) => { tab = v; draw(); });
    let list;
    if (tab === 'ret') {
      const shown = R.filter((r) => match(r.name, r.msg, r.contact));
      list = h('div', h('div.note', ic('lock'), h('span', 'Visible par toi seul. Ce que les joueurs demandent sur leurs données depuis le formulaire (« Tes données et tes droits ») : le formulaire promet une réponse au plus tard sous un mois. Les effacements se font dans la ', h('a', { href: ADMIN_FORM, target: '_blank', rel: 'noopener' }, 'page admin du formulaire'), '.')),
        shown.length ? h('div.fbs', shown.map((r) => retCard(r, T, F))) : empty('check', 'Aucune demande', q ? 'Rien ne correspond à ta recherche.' : 'Personne n’a rien demandé sur ses données.'));
    } else if (tab === 'trombi') {
      const shown = T.filter((t) => match(t.name, t.pun, t.req));
      list = shown.length ? h('div.trombi', shown.map((t) => trombiCard(t))) : empty('image', 'Aucune fiche photo', q ? 'Rien ne correspond à ta recherche.' : 'Personne n’a encore envoyé de photo.');
    } else if (tab === 'avis') {
      const flt = seg([['tous', 'Tous'], ['signes', 'Signés'], ['anon', 'Anonymes']], filtre, (v) => { filtre = v; draw(); });
      const shown = F.filter((f) => (filtre === 'tous' || (filtre === 'anon') === !!f.anon) && match(f.name, f.avis, f.idees, f.bugs));
      list = h('div', h('div.toolbar', flt), shown.length ? h('div.fbs', shown.map((f) => fbCard(f, T))) : empty('star', 'Aucun avis', q ? 'Rien ne correspond à ta recherche.' : 'Personne n’a encore répondu.'));
    } else {
      const key = tab, shown = (key === 'idees' ? withIdeas : withBugs).filter((f) => match(f.name, f[key]));
      list = shown.length ? h('div.fbs', shown.map((f) => h('article.card.fb', h('div.fb-h', author(f), h('small', day(f))), h('div.fb-txt', { html: linkify(f[key]) }), key === 'bugs' && f.dev ? h('p.muted.small', ic('info'), f.dev) : null)))
        : empty(key === 'idees' ? 'bulb' : 'bug', key === 'idees' ? 'Aucune idée' : 'Aucun bug signalé', q ? 'Rien ne correspond à ta recherche.' : '');
    }
    fill(body, tiles, distEl, h('div.toolbar.tabsbar', tabs, search), list);
    if (document.activeElement !== search && q) search.focus();
  }

  const author = (f) => (f.anon ? h('span.who.anon', h('span.av.xs.anon', { html: '' }, ic('mask')), h('b', 'Anonyme')) : h('span.who', h('span.av.xs', { style: { background: '#e8692c' } }, (f.name || '?').trim()[0]?.toUpperCase() || '?'), h('b', f.name)));
  function fbCard(f, T) {
    const t = !f.anon && f.tr ? T.find((x) => x.id === f.tr) : null;
    const sec = (title, txt) => (txt?.trim() ? h('div.fb-sec', h('h3', title), h('div.fb-txt', { html: linkify(txt) })) : null);
    return h('article.card.fb',
      h('div.fb-h', author(f), h('small', day(f)), h('span.pill.' + PLAYED[f.played]?.[1], PLAYED[f.played]?.[0] || f.played), typeof f.note === 'number' ? h('span.score', { style: { '--n': f.note } }, `${f.note}/10`) : null, f.done ? h('span.pill.plain', ic('check'), 'Traité') : null),
      sec('Son avis', f.avis), sec('Ses idées', f.idees), sec('Bugs signalés', f.bugs),
      f.bugs?.trim() && f.dev ? h('p.muted.small', ic('info'), f.dev) : null,
      t ? h('button.btn.ghost.sm', { onclick: () => openTrombi(t) }, ic('image'), 'Voir sa fiche photo') : null,
      !f.avis?.trim() && !f.idees?.trim() && !f.bugs?.trim() ? h('p.muted.small', 'Pas de commentaire.') : null);
  }
  function retCard(r, T, F) {
    const [label, ico] = WHAT[r.what] || WHAT.autre;
    const end = limite(r.t || Date.now()), left = Math.ceil((end - Date.now()) / 864e5);
    const fiches = String(r.tr || '').split(/\s+/).filter(Boolean).map((id) => T.find((x) => x.id === id) || { id, name: 'fiche effacée ou introuvable' });
    const avis = String(r.fb || '').split(/\s+/).filter(Boolean).map((id) => F.find((x) => x.id === id && !x.anon) || { id, name: null });
    return h('article.card.fb.ret' + (r.done ? '.done' : ''),
      h('div.fb-h', h('span.who', h('span.av.xs', { style: { background: '#7a5af8' } }, (r.name || '?').trim()[0]?.toUpperCase() || '?'), h('b', r.name)),
        h('small', r.t ? `${longDay(r.t)} à ${new Date(r.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''),
        h('span.pill.info', ic(ico), label),
        r.done ? h('span.pill.good', ic('check'), 'Traitée') : h('span.pill.' + (left < 0 ? 'bad' : left <= 7 ? 'warn' : 'plain'), ic('clock'), left < 0 ? `En retard de ${plural(-left, 'jour', 'jours')}` : `À traiter avant le ${longDay(end)}`)),
      r.msg?.trim() ? h('div.fb-txt', { html: linkify(r.msg) }) : null,
      r.contact?.trim() ? h('p.small', h('b', 'Pour lui répondre : '), r.contact) : h('p.muted.small', 'Aucun moyen de contact laissé.'),
      fiches.length ? h('p.small', h('b', 'Fiche photo : '), fiches.map((t, i) => [i ? ', ' : '', t.n ? h('a', { href: '#', onclick: (e) => { e.preventDefault(); openTrombi(t); } }, t.name) : t.name])) : null,
      avis.length ? h('p.small', h('b', 'Avis signés : '), avis.map((f, i) => [i ? ', ' : '', f.name ? `${f.name} (${day(f)})` : 'avis effacé ou introuvable'])) : null);
  }
  function trombiCard(t) {
    const pic = h('div.tb-pic', t.gone ? h('span.tb-gone', ic('check'), 'Personnage dessiné') : h('span.spin'));
    const card = h('button.tb' + (t.gone ? '.gone' : ''), { type: 'button', onclick: () => openTrombi(t) }, pic, h('div.tb-t', h('b', t.name), t.pun ? h('span.tb-pun', `« ${t.pun} »`) : null, t.req ? h('small', t.req.length > 110 ? t.req.slice(0, 110) + '…' : t.req) : null), t.gone ? null : h('span.tb-n', ic('image'), String(t.n || 1)));
    if (t.gone) return card;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); thumbOf(t.id, 0).then((src) => fill(pic, isImg(src) ? h('img', { src, alt: t.name }) : ic('user'))); } }, { rootMargin: '300px' });
    io.observe(card); stops.push(() => io.disconnect());
    return card;
  }
  function openTrombi(t) {
    const n = Math.max(1, Math.min(3, t.n || 1));
    const photos = t.gone ? h('div.note', ic('check'), h('span', 'Personnage dessiné : ses photos ont été effacées, comme promis dans le formulaire. La fiche reste tant que le personnage est dans le jeu.')) : h('div.tb-photos', Array.from({ length: n }, (_, i) => {
      const box = h('figure.tb-ph', h('span.spin'));
      thumbOf(t.id, i).then((s) => { if (isImg(s) && !box.querySelector('img.full')) fill(box, h('img', { src: s, alt: '' })); });
      val(`trp/${t.id}/${i}`).then((src) => {
        if (!isImg(src)) { if (!box.querySelector('img')) fill(box, h('p.muted.small', 'Photo manquante (envoi coupé ?)')); return; }
        fill(box, h('img.full', { src, alt: `${t.name}, photo ${i + 1}` }), h('a.btn.ghost.sm', { href: src, download: `${t.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'photo'}-${i + 1}.jpg` }, ic('download'), 'Télécharger'));
      }).catch(() => toast('Photo illisible', 'bad'));
      return box;
    }));
    modal({ title: t.name, wide: true, cls: 'trombi-m', body: h('div', t.pun ? h('p.tb-pun.big', `Jeu de mots : « ${t.pun} »`) : null,
      t.req ? h('div.fb-sec', h('h3', 'Ses demandes pour son personnage'), h('div.fb-txt', { html: linkify(t.req) })) : null, photos,
      h('p.muted.small.tb-lg', ic('lock'), t.lg ? `Autorisations acceptées (droit à l’image, ses photos, majorité ou accord d’un parent, données personnelles) : texte du ${lgDay(t.lg)}.` : 'Autorisations acceptées (fiche envoyée avant la version datée du texte).', ' Photos réservées à l’équipe : ne les publie pas.')) });
  }

  stops.push(watch('fb', (v, _, e) => { if (e) return denied(); fb = v || {}; draw(); }));
  stops.push(watch('tr', (v, _, e) => { if (e) return denied(); tr = v || {}; draw(); }));
  if (S.admin) stops.push(watch('ret', (v, _, e) => { ret = e ? {} : v || {}; draw(); }));
  function denied() { fill(body, empty('lock', 'Accès refusé', 'Les règles de la base ne permettent pas encore de lire les retours. L’administrateur doit coller le nouveau fichier de règles dans Firebase.')); }
  draw();
  return () => stops.forEach((f) => f());
}
