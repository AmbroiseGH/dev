/* Objectifs des mises à jour : écrits par l'administrateur, lisibles par toute l'équipe. */
import { S, onState, jeuxList, groupeTache } from '../state.js';
import { put, patch, del, newKey, TS } from '../fb.js';
import { h, ic, md, modal, confirmBox, toast, field, input, area, empty, dueInfo, plural, fill } from '../ui.js';
import { head, jeuTag, jeuSelect, filtres, barreFiltres, selonEtat, boutonArchive, verrouille, cadenas } from './common.js';
import { editTask } from './taches.js';

const ST = { prevu: ['Prévu', ''], en_cours: ['En cours', 'info'], fait: ['Fait', 'good'] };
const NEXT = { prevu: 'en_cours', en_cours: 'fait', fait: 'prevu' };

export function render(view) {
  const f = filtres('objectifs');
  const draw = () => {
    const etat = f.F.etat;
    const L = Object.entries(S.majs || {}).map(([id, m]) => ({ id, ...m })).filter((m) => (!f.F.cat || m.jeu === f.F.cat) && selonEtat(etat, m, m.sortie))
      .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.ordre ?? 9) - (b.ordre ?? 9) || (a.t || 0) - (b.t || 0));
    if (etat !== 'cours') L.reverse(); // sorties et archives : les plus récentes d'abord
    const rien = etat === 'archives' ? ['Aucune mise à jour archivée', ''] : etat === 'finis' ? ['Aucune mise à jour sortie', ''] : ['Aucune mise à jour en préparation', S.admin ? 'Crée-en une et écris ses objectifs : toute l’équipe les verra.' : 'L’administrateur n’a pas encore écrit de mise à jour.'];
    fill(view,
      head('Objectifs des mises à jour', 'Ce que chaque mise à jour doit apporter, et où on en est.', S.admin ? h('button.btn.primary', { onclick: () => editMaj() }, ic('plus'), 'Nouvelle mise à jour') : null),
      barreFiltres(f, {}, draw),
      L.length ? h('div.majs', L.map(majCard)) : empty('flag', ...rien));
  };
  const stop = onState((w) => { if (w.has('majs') || w.has('jeux') || w.has('taches')) draw(); });
  draw();
  return stop;
}

function majCard(m) {
  const objs = Object.entries(m.objectifs || {}).map(([id, o]) => ({ id, ...o })).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const done = objs.filter((o) => o.statut === 'fait').length, d = dueInfo(m.date);
  const tasks = Object.entries(S.taches || {}).filter(([, t]) => t.majId === m.id);
  const openTasks = tasks.filter(([, t]) => groupeTache(t) !== 'fini').length;
  /* sortie ou archivée : la fiche et ses objectifs ne se modifient plus ; « Remettre en préparation » la rouvre */
  const verrou = verrouille(m, m.sortie), modif = S.admin && !verrou;
  const setSt = (o) => patch(`dev/majs/${m.id}/objectifs/${o.id}`, { statut: NEXT[o.statut || 'prevu'] }).catch((e) => toast(e.message, 'bad'));
  const move = async (i, dir) => {
    const a = objs[i], b = objs[i + dir]; if (!b) return;
    await patch(`dev/majs/${m.id}/objectifs`, { [`${a.id}/ordre`]: b.ordre ?? i + dir, [`${b.id}/ordre`]: a.ordre ?? i });
  };
  const add = input({ placeholder: 'Ajouter un objectif, puis Entrée', maxlength: 300, onkeydown: async (e) => {
    if (e.key !== 'Enter' || !add.value.trim()) return;
    const texte = add.value.trim(); add.value = '';
    const ordre = objs.length ? Math.max(...objs.map((o) => o.ordre ?? 0)) + 1 : 0;
    await put(`dev/majs/${m.id}/objectifs/${newKey(`dev/majs/${m.id}/objectifs`)}`, { texte, statut: 'prevu', ordre }).catch((er) => toast(er.message, 'bad'));
  } });
  return h('article.card.maj' + (m.sortie ? '.out' : ''),
    h('div.maj-h', h('div', h('h2', m.nom), h('div.tc-meta', jeuTag(m.jeu), m.sortie ? h('span.pill.good', ic('check'), 'Sortie') : d ? h('span.due' + (d.late ? '.late' : ''), ic('calendar'), `prévue ${d.label}`) : null,
      tasks.length ? h('a.tag.link', { href: '#/taches' }, ic('tasks'), plural(openTasks, 'tâche en cours', 'tâches en cours')) : null, verrou ? cadenas(m) : null)),
    S.admin ? h('div.pactions', boutonArchive('dev/majs/' + m.id, m, !!m.sortie, { petit: true }),
      m.sortie && !m.archive ? h('button.btn.ghost.sm', { type: 'button', onclick: () => patch('dev/majs/' + m.id, { sortie: false }).then(() => toast('Remise en préparation : elle se modifie de nouveau', 'good')).catch((e) => toast(e.message, 'bad')) }, ic('refresh'), 'Remettre en préparation') : null,
      !verrou ? h('button.icon-btn', { title: 'Modifier', 'aria-label': 'Modifier', onclick: () => editMaj(m.id) }, ic('edit'))
        : h('button.icon-btn', { title: 'Supprimer', 'aria-label': 'Supprimer la mise à jour', onclick: () => supprimerMaj(m.id) }, ic('trash'))) : null),
    m.texte ? h('div.prose', { html: md(m.texte) }) : null,
    objs.length ? [h('div.progress.big', h('i', { style: { width: Math.round((100 * done) / objs.length) + '%' } })), h('p.muted.small', `${done} sur ${objs.length} objectif${objs.length > 1 ? 's' : ''} atteint${done > 1 ? 's' : ''}`)] : null,
    h('ul.objs', objs.map((o, i) => h('li.obj.' + (o.statut || 'prevu'),
      modif ? h('button.ob-st', { type: 'button', title: `${ST[o.statut || 'prevu'][0]} : cliquer pour changer`, 'aria-label': 'Changer l’état', onclick: () => setSt(o) }, h('i')) : h('span.ob-st', h('i')),
      h('span.ob-t', o.texte), h('span.pill.' + (ST[o.statut || 'prevu'][1] || 'plain'), ST[o.statut || 'prevu'][0]),
      modif ? h('span.ob-a', h('button.icon-btn.sm', { 'aria-label': 'Monter', onclick: () => move(i, -1), disabled: i === 0 }, ic('up')), h('button.icon-btn.sm', { 'aria-label': 'Descendre', onclick: () => move(i, 1), disabled: i === objs.length - 1 }, ic('down')),
        h('button.icon-btn.sm', { 'aria-label': 'Modifier', onclick: () => editObj(m.id, o) }, ic('edit')),
        h('button.icon-btn.sm', { 'aria-label': 'Supprimer', onclick: async () => { if (await confirmBox(`Supprimer l’objectif « ${o.texte} » ?`, { ok: 'Supprimer', danger: true })) del(`dev/majs/${m.id}/objectifs/${o.id}`); } }, ic('trash'))) : null))),
    !objs.length && !modif ? h('p.muted', 'Pas encore d’objectif.') : null,
    modif ? h('div.obj-add', ic('plus'), add) : null,
    modif ? h('div.maj-foot', h('button.btn.ghost.sm', { onclick: () => editTask(null, { jeu: m.jeu, majId: m.id }) }, ic('tasks'), 'Créer une tâche pour cette mise à jour')) : null);
}

function editObj(mid, o) {
  const f = area({ value: o.texte, rows: 3, maxlength: 300 });
  modal({ title: 'Modifier l’objectif', body: field('Objectif', f), actions: [{ label: 'Annuler', kind: 'ghost' }, { label: 'Enregistrer', kind: 'primary', onClick: async () => {
    if (!f.value.trim()) throw new Error('L’objectif est vide.');
    await patch(`dev/majs/${mid}/objectifs/${o.id}`, { texte: f.value.trim() });
  } }] });
}

/* Supprimer une mise à jour et ses objectifs (aussi quand elle est sortie ou archivée). Renvoie faux si l'on renonce. */
async function supprimerMaj(id) {
  const m = S.majs?.[id]; if (!m) return false;
  if (!(await confirmBox(`Supprimer « ${m.nom} » et ses objectifs ?`, { ok: 'Supprimer', danger: true }))) return false;
  try { await del('dev/majs/' + id); toast('Mise à jour supprimée'); return true; } catch (e) { toast(e.message, 'bad'); return false; }
}

function editMaj(id) {
  if (id && S.majs?.[id] && verrouille(S.majs[id], S.majs[id].sortie)) { toast('Mise à jour clôturée : remets-la en préparation pour la modifier.', 'bad'); return; }
  const m = id ? S.majs[id] : { nom: '', jeu: jeuxList()[0]?.id || '', texte: '', date: '' };
  const fNom = input({ value: m.nom, maxlength: 80, placeholder: 'Ex. : Mise à jour de Noël' });
  const fJeu = jeuSelect(m.jeu, 'Aucune catégorie');
  const fDate = input({ type: 'date', value: m.date || '' });
  const fTxt = area({ value: m.texte || '', rows: 5, maxlength: 6000, placeholder: 'L’idée générale de la mise à jour' });
  modal({ title: id ? 'Modifier la mise à jour' : 'Nouvelle mise à jour', body: h('div.form', field('Nom', fNom), h('div.form-2', field('Catégorie', fJeu), field('Sortie prévue', fDate)), field('Description', fTxt, 'Mise en forme : - liste, **gras**, [texte](https://lien).')), actions: [
    ...(id ? [
      { label: 'Supprimer', kind: 'danger-ghost', icon: 'trash', onClick: async () => { if (!(await supprimerMaj(id))) return false; } },
      /* sortie de nouveau après une remise en préparation : elle garde sa vraie date de sortie (l'avancée de l'équipe ne change pas de semaine) */
      { label: m.sortie ? 'Remettre en préparation' : 'Marquer comme sortie', kind: 'ghost', onClick: () => patch('dev/majs/' + id, m.sortie ? { sortie: false } : { sortie: true, sortieLe: m.sortieLe || TS() }) }] : []),
    { label: 'Annuler', kind: 'ghost' },
    { label: 'Enregistrer', kind: 'primary', onClick: async () => {
      const nom = fNom.value.trim(); if (!nom) throw new Error('Donne un nom à la mise à jour.');
      const data = { nom, jeu: fJeu.value || null, date: fDate.value || null, texte: fTxt.value.trim() };
      if (id) await patch('dev/majs/' + id, data); else await put('dev/majs/' + newKey('dev/majs'), { ...data, t: TS(), ordre: Object.keys(S.majs || {}).length + 1 });
      toast('Mise à jour enregistrée', 'good');
    } }
  ] });
}
