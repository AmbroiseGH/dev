/* Jeux : la fiche de chaque jeu (liens pour jouer, informations utiles à l'équipe). Seul le créateur modifie les fiches
   (liens de la version promo et de la Beta) ; chaque membre peut y ajouter le lien de sa propre version (perso/<uid>). */
import { S, onState, jeuxList, groupeTache, PALETTE, nom } from '../state.js';
import { put, del, newKey, patch, TS, frError } from '../fb.js';
import { h, ic, md, modal, confirmBox, toast, field, input, area, empty, plural, fill } from '../ui.js';
import { head, back, card, avatar } from './common.js';

export function render(view, [id]) {
  const draw = () => (id ? detail(view, id) : list(view));
  const stop = onState((w) => { if (w.has('jeux') || w.has('taches') || w.has('majs')) draw(); });
  draw();
  return stop;
}

function playLinks(g) {
  const L = Object.entries(g.liens || {}).sort((a, b) => (a[1].ordre ?? 9) - (b[1].ordre ?? 9));
  return L.length ? h('div.links', L.map(([, l]) => h('a.linkcard' + (l.jouer ? '.play' : ''), { href: l.url, target: '_blank', rel: 'noopener', style: { '--c': g.couleur || '#e8692c' } },
    h('span.lc-i', ic(l.jouer ? 'play' : 'link')), h('span.lc-t', h('b', l.nom), l.desc ? h('small', l.desc) : null, h('small.url', l.url.replace(/^https?:\/\//, ''))), ic('external', 'lc-ext')))) : null;
}

function list(view) {
  const games = jeuxList();
  fill(view, 
    head('Jeux', 'Les fiches de nos jeux : où les jouer, et ce qu’il faut savoir pour travailler dessus.', S.proprio ? h('button.btn.primary', { onclick: () => edit() }, ic('plus'), 'Ajouter un jeu') : null),
    games.length ? h('div.gamegrid', games.map((g) => {
      const open = Object.values(S.taches || {}).filter((t) => t.jeu === g.id && groupeTache(t) !== 'fini').length;
      return h('article.gamecard', { style: { '--c': g.couleur || '#e8692c' } },
        h('a.gc-head', { href: '#/jeux/' + g.id }, h('h2', g.nom), g.accroche ? h('p', g.accroche) : null, h('span.gc-meta', plural(open, 'tâche en cours', 'tâches en cours'))),
        playLinks(g), Object.keys(g.perso || {}).length ? h('a.gc-perso', { href: '#/jeux/' + g.id }, ic('users'), plural(Object.keys(g.perso).length, 'version de l’équipe', 'versions de l’équipe')) : null,
        h('a.more', { href: '#/jeux/' + g.id }, 'Lire la fiche', ic('right')));
    })) : empty('games', 'Aucun jeu', S.proprio ? 'Ajoute la fiche de votre premier jeu.' : 'Le créateur n’a pas encore ajouté de jeu.'));
}

function detail(view, id) {
  const g = S.jeux?.[id];
  if (!g) { fill(view, back('#/jeux', 'Jeux'), empty('games', 'Jeu introuvable', 'Il a peut-être été supprimé.')); return; }
  const majs = Object.entries(S.majs || {}).filter(([, m]) => m.jeu === id && !m.archive);
  const open = Object.entries(S.taches || {}).filter(([, t]) => t.jeu === id && groupeTache(t) !== 'fini');
  fill(view, 
    back('#/jeux', 'Jeux'),
    h('header.gamehero', { style: { '--c': g.couleur || '#e8692c' } }, h('div', h('h1', g.nom), g.accroche ? h('p', g.accroche) : null),
      S.proprio ? h('div.pactions', h('button.btn.ghost', { onclick: () => edit(id) }, ic('edit'), 'Modifier')) : null),
    playLinks(g),
    versions(id, g),
    h('div.gamecols',
      h('article.card.prose', g.infos ? h('div', { html: md(g.infos) }) : h('p.muted', S.proprio ? 'Écris ici ce que l’équipe doit savoir sur ce jeu (bouton Modifier).' : 'Pas encore d’informations sur ce jeu.')),
      h('aside.gameside',
        card('Mises à jour', majs.length ? h('div.rows', majs.map(([mid, m]) => h('a.row', { href: '#/objectifs' }, ic('flag'), h('span.row-main', h('b', m.nom), h('span.row-sub', m.sortie ? 'sortie' : 'en préparation'))))) : h('p.muted', 'Aucune pour l’instant.')),
        card('Tâches en cours', open.length ? h('div.rows', open.slice(0, 8).map(([tid, t]) => h('a.row', { href: '#/taches/' + tid }, ic('tasks'), h('span.row-main', h('b', t.titre))))) : h('p.muted', 'Aucune.'), h('a.more', { href: '#/taches/jeu/' + id }, 'Toutes les tâches', ic('right'))))));
}

/* Versions de l'équipe : le lien de la copie du jeu de chacun (par exemple sa copie sur GitHub Pages).
   Elles ne remplacent jamais la version promo ni la Beta, que seul le créateur modifie. */
function versions(id, g) {
  const L = Object.entries(g.perso || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  const mine = g.perso?.[S.uid];
  return h('section.card.versions', h('div.versions-h', h('h2.card-t', ic('users'), 'Versions de l’équipe'),
    h('button.btn.sm' + (mine ? '.ghost' : '.primary'), { type: 'button', onclick: () => editVersion(id, g) }, ic(mine ? 'edit' : 'plus'), mine ? 'Modifier ma version' : 'Ajouter ma version')),
  L.length ? h('div.links', L.map(([uid, v]) => h('div.version', h('a.linkcard', { href: v.url, target: '_blank', rel: 'noopener', style: { '--c': g.couleur || '#e8692c' } },
    h('span.lc-i', avatar(uid, 'sm')), h('span.lc-t', h('b', v.nom), h('small', nom(uid) + (v.desc ? ' · ' + v.desc : '')), h('small.url', v.url.replace(/^https?:\/\//, ''))), ic('external', 'lc-ext')),
    uid === S.uid || S.proprio ? h('button.icon-btn', { type: 'button', 'aria-label': 'Enlever cette version', title: 'Enlever cette version', onclick: async () => {
      if (!(await confirmBox(`Enlever « ${v.nom} » de la fiche ? Le jeu lui-même n’est pas touché.`, { ok: 'Enlever', danger: true }))) return;
      del(`dev/jeux/${id}/perso/${uid}`).then(() => toast('Version enlevée')).catch((e) => toast(frError(e), 'bad'));
    } }, ic('trash')) : null))) : h('p.muted.small', 'Tu as ta propre copie du jeu (par exemple sur ton GitHub) ? Ajoute son lien ici pour que l’équipe puisse l’essayer. La version promo et la Beta ne changent pas.'));
}
function editVersion(id, g) {
  const v = g.perso?.[S.uid] || { nom: 'Version de ' + nom(S.uid).split(/\s+/)[0], url: '', desc: '' };
  const fNom = input({ value: v.nom, maxlength: 60 }), fUrl = input({ value: v.url, type: 'url', placeholder: 'https://…', maxlength: 300 }), fDesc = input({ value: v.desc || '', maxlength: 160, placeholder: 'Ce qu’elle a de différent (facultatif)' });
  modal({ title: 'Ma version de ' + g.nom, body: h('div.form', field('Nom', fNom), field('Lien', fUrl), field('Description', fDesc)), actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: 'Enregistrer', kind: 'primary', onClick: async () => {
      const n = fNom.value.trim(), u = fUrl.value.trim(), d = fDesc.value.trim();
      if (!n) throw new Error('Donne un nom à ta version.');
      if (!/^https:\/\/[^ ]+$/.test(u)) throw new Error('Le lien doit commencer par https:// (sans espace).');
      await put(`dev/jeux/${id}/perso/${S.uid}`, { nom: n, url: u, ...(d ? { desc: d } : {}), t: TS() }).catch((e) => { throw new Error(frError(e)); });
      toast('Ta version est sur la fiche', 'good');
    } }] });
}

/* Ajout ou modification d'une fiche (créateur). */
function edit(id) {
  const g = id ? S.jeux[id] : { nom: '', accroche: '', couleur: PALETTE[0], liens: {}, infos: '' };
  const fNom = input({ value: g.nom, maxlength: 60, placeholder: 'Nom du jeu' });
  const fAcc = input({ value: g.accroche || '', maxlength: 200, placeholder: 'Une phrase pour le présenter' });
  let col = g.couleur || PALETTE[0];
  const cols = h('div.swatches', PALETTE.map((c) => h('button.sw' + (c === col ? '.on' : ''), { type: 'button', style: { background: c }, 'aria-label': c, onclick: (e) => { col = c; [...cols.children].forEach((x) => x.classList.toggle('on', x === e.currentTarget)); } })));
  const rows = h('div.linkrows');
  const addRow = (l = { nom: '', url: '', desc: '', jouer: false }) => {
    const r = h('div.linkrow', input({ value: l.nom, placeholder: 'Nom (ex. Version promo)', maxlength: 60, class: 'lr-nom' }), input({ value: l.url, placeholder: 'https://…', type: 'url', class: 'lr-url' }),
      input({ value: l.desc || '', placeholder: 'Description (facultatif)', maxlength: 160, class: 'lr-desc' }),
      h('label.check', h('input', { type: 'checkbox', class: 'lr-play', checked: !!l.jouer }), 'bouton « Jouer »'),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Retirer ce lien', onclick: () => r.remove() }, ic('trash')));
    rows.append(r);
  };
  Object.values(g.liens || {}).sort((a, b) => (a.ordre ?? 9) - (b.ordre ?? 9)).forEach(addRow);
  const fInfos = area({ value: g.infos || '', rows: 16, class: 'mono' });
  const body = h('div.form', field('Nom', fNom), field('Accroche', fAcc), field('Couleur', cols),
    h('div.field', h('span.lab', 'Liens'), rows, h('button.btn.ghost.sm', { type: 'button', onclick: () => addRow() }, ic('plus'), 'Ajouter un lien')),
    field('Informations pour l’équipe', fInfos, 'Mise en forme : # Titre, - liste, **gras**, [texte](https://lien).'));
  modal({ title: id ? 'Modifier la fiche' : 'Nouveau jeu', wide: true, body, actions: [
    ...(id ? [{ label: 'Supprimer', kind: 'danger-ghost', icon: 'trash', onClick: async () => {
      if (!(await confirmBox(`Supprimer la fiche « ${g.nom} » ? Ses tâches et mises à jour restent, sans jeu.`, { ok: 'Supprimer', danger: true }))) return false;
      await del('dev/jeux/' + id); location.hash = '#/jeux'; toast('Fiche supprimée');
    } }] : []),
    { label: 'Annuler', kind: 'ghost' },
    { label: 'Enregistrer', kind: 'primary', onClick: async () => {
      const nom = fNom.value.trim(); if (!nom) throw new Error('Donne un nom au jeu.');
      const liens = {}; let i = 0;
      for (const r of rows.children) {
        const n = r.querySelector('.lr-nom').value.trim(), u = r.querySelector('.lr-url').value.trim();
        if (!n && !u) continue;
        if (!/^https?:\/\//.test(u)) throw new Error(`Le lien « ${n || u} » doit commencer par https://`);
        liens['l' + i] = { nom: n || u, url: u, desc: r.querySelector('.lr-desc').value.trim(), jouer: r.querySelector('.lr-play').checked, ordre: i++ };
      }
      const data = { nom, accroche: fAcc.value.trim(), couleur: col, liens, infos: fInfos.value, ordre: g.ordre ?? Object.keys(S.jeux || {}).length + 1 };
      if (id) await patch('dev/jeux/' + id, data); else { const k = newKey('dev/jeux'); await put('dev/jeux/' + k, data); location.hash = '#/jeux/' + k; }
      toast('Fiche enregistrée', 'good');
    } }
  ] });
}
