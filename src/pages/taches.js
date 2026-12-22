/* Tâches : l'administrateur les crée et les confie ; chacun rend son travail (fichiers, texte, lien) ;
   l'administrateur valide ou demande des corrections. */
import { S, onState, groupeTache, etatDe, ETATS, nom, prenom, membresList, jeuxList, can, comsNonLus, luComs } from '../state.js';
import { nouvelleIdee } from './idees.js';
import { fmtDuree } from '../activite.js';
import { put, patch, del, val, newKey, watch, TS, frError } from '../fb.js';
import { h, ic, $, md, linkify, modal, confirmBox, toast, field, input, area, select, chips, empty, pill, ago, dueInfo, plural, fill } from '../ui.js';
import { head, back, card, avatar, who, jeuTag, jeuSelect, filtres, barreFiltres, selonEtat, boutonArchive, verrouille, cadenas, reactions } from './common.js';
import { picker, uploadAll, fileList, fileTile, progressBar } from '../files.js';

export const ATTENDUS = [['image', 'Image', 'image'], ['son', 'Son', 'music'], ['texte', 'Texte', 'text'], ['fichier', 'Fichier', 'file'], ['lien', 'Lien', 'link']];
const ACCEPT = { image: 'image/*', son: 'audio/*', fichier: '' };

export function render(view, args) {
  if (args[0] && args[0] !== 'jeu') return detail(view, args[0]);
  return list(view, args[0] === 'jeu' ? args[1] : '');
}

/* ---------- la liste ---------- */
function list(view, jeu0) {
  const hasMine = () => Object.values(S.taches || {}).some((t) => t.pour?.[S.uid]);
  const f = filtres('taches', { scope: S.admin || !hasMine() ? 'all' : 'mine' });
  if (jeu0) f.set('cat', jeu0);
  const draw = () => {
    const avecMes = hasMine() || S.admin, scope = avecMes ? f.F.scope : 'all';
    let T = Object.entries(S.taches || {}).map(([id, t]) => ({ id, ...t }));
    if (scope === 'mine') T = T.filter((t) => t.pour?.[S.uid]);
    const total = T.length;
    if (f.F.cat) T = T.filter((t) => t.jeu === f.F.cat);
    /* terminée : pour moi (Mes tâches) quand mon travail est validé, pour l'équipe (Toutes) quand tout le monde l'est */
    const finie = (t) => (scope === 'mine' ? t.fini || etatDe(t, S.uid) === 'valide' : groupeTache(t) === 'fini');
    const etat = f.F.etat;
    T = T.filter((t) => selonEtat(etat, t, finie(t)));
    const byDue = (a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999') || (b.priorite === 'haute') - (a.priorite === 'haute') || (b.t || 0) - (a.t || 0);
    const recent = (a, b) => (b.archiveLe || b.modif || b.t || 0) - (a.archiveLe || a.modif || a.t || 0);
    let groups;
    if (etat !== 'cours') groups = [[etat === 'archives' ? 'Archives' : 'Terminées', T.sort(recent)]];
    else if (scope === 'mine') {
      const e = (t) => etatDe(t, S.uid);
      groups = [['À faire', T.filter((t) => ['a_faire', 'en_cours', 'a_revoir'].includes(e(t)))], ['Rendues, en attente de l’administrateur', T.filter((t) => e(t) === 'rendu')]];
    } else {
      groups = [['À vérifier', T.filter((t) => groupeTache(t) === 'rendu')], ['À revoir', T.filter((t) => groupeTache(t) === 'a_revoir')], ['En cours', T.filter((t) => groupeTache(t) === 'ouvert')]];
    }
    const vide = etat === 'archives' ? 'Aucune tâche archivée.' : etat === 'finis' ? 'Aucune tâche terminée.' : 'Aucune tâche en cours.';
    fill(view,
      head('Tâches', S.admin ? 'Crée une tâche, confie-la, puis vérifie ce qui t’est rendu.' : 'Le travail confié par l’administrateur, et ce que tu lui as rendu.',
        S.admin ? h('button.btn.primary', { onclick: () => editTask() }, ic('plus'), 'Nouvelle tâche') : null),
      barreFiltres(f, { propre: avecMes ? { cle: 'scope', options: [['mine', 'Mes tâches'], ['all', 'Toutes']] } : null }, draw),
      !total ? empty('tasks', scope === 'mine' ? 'Aucune tâche pour toi' : 'Aucune tâche', S.admin ? 'Crée la première avec le bouton « Nouvelle tâche ».' : 'L’administrateur ne t’a encore rien confié.')
        : !T.length ? empty('tasks', 'Rien ici', vide)
        : h('div.groups', groups.map(([title, items]) => {
          if (!items.length && (etat !== 'cours' || title === 'À revoir')) return null;
          if (etat === 'cours') items.sort(byDue);
          return h('section.group', h('h2.group-t', title, h('span.n', String(items.length))),
            items.length ? h('div.tasklist', items.map(taskCard)) : h('p.muted.small', 'Rien ici.'));
        })));
  };
  const stop = onState((w) => { if (w.has('taches') || w.has('membres') || w.has('jeux') || w.has('comsRendus') || w.has('lu')) draw(); });
  draw();
  return stop;
}

function taskCard(t) {
  const d = dueInfo(t.echeance), g = groupeTache(t);
  const att = Object.keys(t.attendu || {});
  return h('a.taskcard' + (g === 'fini' ? '.done' : ''), { href: '#/taches/' + t.id },
    h('div.tc-top', h('b.tc-t', t.titre), comsNonLus(t.id) ? h('span.pill.info.tc-coms', { title: 'Nouveaux commentaires sur les rendus' }, ic('chat'), String(comsNonLus(t.id))) : null,
      t.priorite === 'haute' ? h('span.pill.bad', ic('fire'), 'Prioritaire') : null),
    h('div.tc-meta', jeuTag(t.jeu), d && g !== 'fini' ? h('span.due' + (d.late ? '.late' : ''), ic('clock'), d.late ? `en retard (${d.label})` : `pour ${d.label}`) : null,
      att.length ? h('span.att', att.map((a) => ic(ATTENDUS.find((x) => x[0] === a)?.[2] || 'file'))) : null),
    h('div.tc-who', Object.keys(t.pour || {}).map((u) => { const e = etatDe(t, u); return h('span.tw', { title: `${nom(u)} : ${ETATS[e][0]}` }, avatar(u, 'xs'), h('span.tw-n', prenom(u)), h('i.sd.' + e)); })));
}

/* ---------- une tâche ---------- */
function detail(view, tid) {
  /* le formulaire de rendu est gardé d'un affichage à l'autre : texte, fichiers choisis et envoi en cours ne sont pas perdus */
  let rendus = null, stopR = null, comp = null, compKey = '', coms = {}, comsCharges = false, stopC = null, reacs = {}, stopE = null;
  /* commentaires sous les rendus : un bloc par rendu, gardé lui aussi (texte en cours d'écriture, liste dépliée ou non) */
  const blocs = new Map();
  const bloc = (rid) => { if (!blocs.has(rid)) blocs.set(rid, blocComs(tid, rid)); const b = blocs.get(rid); b.maj(coms[rid], comsCharges); return b; };
  const marquerLu = () => {
    const dernier = Math.max(0, ...Object.values(coms).flatMap((R) => Object.values(R || {})).filter((c) => c?.par !== S.uid).map((c) => c.t || 0));
    if (dernier > luComs(tid) && document.visibilityState === 'visible') put(`dev/lu/${S.uid}/cr-${tid}`, TS()).catch(() => {});
  };
  const onVis = () => marquerLu();
  const startRendus = () => {
    const t = S.taches?.[tid];
    const may = S.admin || !!t?.pour?.[S.uid];
    if (may && !stopR) {
      stopR = watch('dev/rendus/' + tid, (v) => { rendus = v || {}; draw(); });
      stopC = watch('dev/comsRendus/' + tid, (v) => { coms = v || {}; comsCharges = true; draw(); marquerLu(); });
    }
    /* réactions sur les rendus : seulement une fois les nouvelles règles en ligne (sinon la lecture serait refusée) */
    if (may && !stopE && S.regles.reactions) stopE = watch('dev/reacRendus/' + tid, (v) => { reacs = v || {}; draw(); });
    if (!may && stopR) { stopR(); stopR = null; stopC?.(); stopC = null; stopE?.(); stopE = null; rendus = null; coms = {}; reacs = {}; comsCharges = false; }
  };
  const draw = () => {
    const t = S.taches?.[tid];
    if (!t) { fill(view, back('#/taches', 'Tâches'), empty('tasks', 'Tâche introuvable', 'Elle a peut-être été supprimée.')); return; }
    const d = dueInfo(t.echeance), g = groupeTache(t), pour = Object.keys(t.pour || {});
    /* terminée ou archivée : plus de modification ni de rendu (les commentaires restent possibles) */
    const verrou = verrouille(t, g === 'fini');
    const mine = !!t.pour?.[S.uid], myState = etatDe(t, S.uid);
    const att = Object.keys(t.attendu || {});
    let compEl = null;
    if (mine && !verrou) {
      const key = att.slice().sort().join(',');
      if (!comp || compKey !== key) { comp = composer(t, tid, comp?.__draft?.()); compKey = key; }
      comp.__state(myState);
      compEl = comp;
    } else comp = null;
    /* garder le curseur dans la zone où l'on écrit pendant que la page se redessine (nouveau commentaire, nouveau rendu…) */
    const actif = document.activeElement, sel = actif?.tagName === 'TEXTAREA' ? [actif.selectionStart, actif.selectionEnd] : null;
    fill(view, 
      back('#/taches', 'Tâches'),
      h('header.taskhead', h('div', h('h1', t.titre), h('div.tc-meta', jeuTag(t.jeu), pill(g === 'fini' ? 'Terminée' : g === 'rendu' ? 'À vérifier' : g === 'a_revoir' ? 'À revoir' : 'En cours', g === 'fini' ? 'good' : g === 'rendu' ? 'warn' : g === 'a_revoir' ? 'bad' : 'info'),
        t.priorite === 'haute' ? h('span.pill.bad', ic('fire'), 'Prioritaire') : null,
        d ? h('span.due' + (d.late && g !== 'fini' ? '.late' : ''), ic('calendar'), `À rendre ${d.label}`) : null,
        t.majId && S.majs?.[t.majId] ? h('a.tag.link', { href: '#/objectifs' }, ic('flag'), S.majs[t.majId].nom) : null,
        verrou ? cadenas(t) : null)),
        S.admin ? h('div.pactions', boutonArchive('dev/taches/' + tid, t, g === 'fini'),
          !verrou ? h('button.btn.ghost', { onclick: () => editTask(tid) }, ic('edit'), 'Modifier') : null,
          t.archive ? null : g === 'fini' ? h('button.btn.ghost', { onclick: () => rouvrir(t, tid) }, ic('refresh'), 'Rouvrir la tâche')
            : h('button.btn.ghost', { onclick: async () => { await patch('dev/taches/' + tid, { fini: true, rouverte: null }); toast('Tâche terminée', 'good'); } }, ic('check'), 'Terminer'),
          h('button.icon-btn', { title: 'Supprimer', 'aria-label': 'Supprimer la tâche', onclick: () => removeTask(tid) }, ic('trash'))) : null),
      h('div.taskcols',
        h('div.taskmain',
          card('Consignes', t.texte ? h('div.prose', { html: md(t.texte) }) : h('p.muted', 'Pas de consigne écrite.'),
            att.length ? h('div.attendu', h('span.lab', 'À rendre :'), att.map((a) => { const x = ATTENDUS.find((y) => y[0] === a); return h('span.chip.static', ic(x?.[2] || 'file'), x?.[1] || a); })) : null,
            t.pj ? [h('h3.sub-t', 'Fichiers de référence'), fileList(t.pj)] : null),
          rendus !== null ? card('Rendus et retours', thread(rendus, tid, bloc, verrou, reacs)) : null,
          compEl,
          !mine && !S.admin ? h('p.muted.small', 'Les rendus de cette tâche sont visibles par l’administrateur et les personnes à qui elle est confiée.') : null),
        h('aside.taskside', card('Confiée à', pour.length ? h('div.rows', pour.map((u) => {
          const e = etatDe(t, u);
          return h('div.row', who(u), pill(ETATS[e][0], ETATS[e][1]),
            S.admin && !verrou && e === 'rendu' ? h('div.row-actions', h('button.btn.sm.good', { onclick: () => review(t, tid, u, true) }, ic('check'), 'Valider'), h('button.btn.sm.ghost', { onclick: () => review(t, tid, u, false) }, 'À revoir')) : null,
            S.admin && !verrou && (e === 'valide' || e === 'a_revoir') ? h('button.link.small', { onclick: () => review(t, tid, u, e !== 'valide') }, e === 'valide' ? 'Demander des corrections' : 'Valider quand même') : null);
        })) : h('p.muted', 'Personne pour l’instant.')),
          h('p.muted.small.creee', `Créée${t.par ? ' par ' + nom(t.par) : ''} ${ago(t.t)}${t.modif && t.modif - (t.t || 0) > 60000 ? ` · modifiée ${ago(t.modif)}` : ''}`,
            t.dureeCreation ? h('span.pill.plain.duree', { title: 'Temps passé à préparer cette tâche' }, ic('clock'), fmtDuree(t.dureeCreation)) : null))));
    if (sel && actif.isConnected && document.activeElement !== actif) { actif.focus({ preventScroll: true }); actif.setSelectionRange(...sel); }
    for (const rid of blocs.keys()) if (!rendus?.[rid]) blocs.delete(rid);
  };
  const stop = onState((w) => { if (w.has('taches') || w.has('membres') || w.has('majs') || w.has('regles')) { startRendus(); draw(); } });
  document.addEventListener('visibilitychange', onVis);
  startRendus(); draw();
  return () => { stop(); stopR?.(); stopC?.(); stopE?.(); document.removeEventListener('visibilitychange', onVis); };
}

function thread(rendus, tid, bloc, verrou = false, reacs = {}) {
  const R = Object.entries(rendus || {}).map(([id, r]) => ({ id, ...r })).sort((a, b) => (a.t || 0) - (b.t || 0));
  if (!R.length) return h('p.muted', 'Rien de rendu pour l’instant.');
  return h('div.thread', R.map((r) => r.type === 'avis'
    ? h('div.msg.avis' + (r.ok ? '.ok' : '.ko'), h('div.msg-h', avatar(r.par, 'xs'), h('b', prenom(r.par)), h('span', r.ok ? ` a validé le travail de ${prenom(r.pour)}` : ` demande des corrections à ${prenom(r.pour)}`), h('small', ago(r.t))),
      r.texte ? h('div.msg-b', { html: linkify(r.texte) }) : null)
    : h('div.msg.envoi' + ((r.par === S.uid || S.admin) && !verrou ? '.del' : ''), h('div.msg-h', avatar(r.par, 'xs'), h('b', nom(r.par)), h('span', r.idee ? ' a rendu une fiche idée' : ' a rendu son travail'), h('small', ago(r.t) + (r.modif ? ` · modifié ${ago(r.modif)}` : '')), r.duree ? h('span.pill.plain.duree', ic('clock'), fmtDuree(r.duree)) : null,
      h('span.msg-acts', r.par === S.uid && !r.idee && !verrou ? h('button.icon-btn.sm', { title: 'Modifier mon rendu', 'aria-label': 'Modifier mon rendu', onclick: () => editRendu(tid, r) }, ic('edit')) : null,
        (r.par === S.uid || S.admin) && !verrou ? h('button.icon-btn.sm', { title: 'Supprimer ce rendu', 'aria-label': 'Supprimer ce rendu', onclick: () => removeRendu(tid, r) }, ic('trash')) : null)),
      r.idee ? ideeRendu(r) : r.texte ? h('div.msg-b', { html: linkify(r.texte) }) : null,
      r.lien ? h('a.msg-link', { href: r.lien, target: '_blank', rel: 'noopener noreferrer' }, ic('link'), r.lien) : null,
      fileList(r.pj),
      reactions(`dev/reacRendus/${tid}/${r.id}`, reacs[r.id], { quoi: 'ce rendu' }),
      bloc(r.id))));
}

/* Commentaires sous un rendu (dev/comsRendus/<tâche>/<rendu>) : un bouton « Commentaires (n) » déplie ou replie la liste.
   Replié par défaut au-delà de 2 commentaires ; le choix de chacun est gardé sur l'appareil. La zone d'écriture est en bas. */
const PLI_KEY = 'dev-coms-rendus';
const plis = () => { try { return JSON.parse(localStorage.getItem(PLI_KEY) || '{}') || {}; } catch { return {}; } };
function garderPli(rid, ouvert) {
  const P = plis(); delete P[rid]; P[rid] = ouvert ? 1 : 0;
  const k = Object.keys(P); for (const x of k.slice(0, Math.max(0, k.length - 300))) delete P[x]; // les 300 derniers choix suffisent
  try { localStorage.setItem(PLI_KEY, JSON.stringify(P)); } catch { /* stockage plein ou interdit */ }
}
function blocComs(tid, rid) {
  let L = [], ouvert = null;
  const f = area({ rows: 1, maxlength: 2000, placeholder: 'Ton commentaire…', 'aria-label': 'Commenter ce rendu' });
  const send = h('button.btn.primary.sm', { type: 'button', onclick: async () => {
    const texte = f.value.trim(); if (!texte) return;
    send.disabled = true; f.value = '';
    try { await put(`dev/comsRendus/${tid}/${rid}/${newKey(`dev/comsRendus/${tid}/${rid}`)}`, { par: S.uid, texte, t: TS() }); }
    catch (e) { f.value = texte; toast(frError(e), 'bad'); } finally { send.disabled = false; }
  }, 'aria-label': 'Commenter', title: 'Commenter' }, ic('send'), h('span.rc-lab', 'Commenter'));
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click(); });
  const lab = h('span'), fl = h('span.rc-fl'), liste = h('div.com-list');
  const btn = h('button.rc-btn', { type: 'button', onclick: () => { ouvert = !estOuvert(); garderPli(rid, ouvert); dessiner(); if (ouvert) f.focus({ preventScroll: true }); } }, ic('chat'), lab, fl);
  const corps = h('div.rc-in', liste, h('div.com-new', f, send));
  const el = h('div.rcoms', btn, corps);
  /* déplié ou replié : décidé une fois, à l'arrivée des commentaires (le choix gardé, sinon replié au-delà de 2),
     pour que la liste ne se replie pas toute seule quand un 3e commentaire arrive pendant qu'on lit */
  const estOuvert = () => !!ouvert;
  const dessiner = () => {
    const o = estOuvert();
    lab.textContent = `Commentaires (${L.length})`;
    fill(fl, ic(o ? 'up' : 'down'));
    btn.setAttribute('aria-expanded', String(o)); corps.hidden = !o;
    fill(liste, ...L.map((c) => h('div.com', avatar(c.par, 'xs'), h('div.com-b', h('div.com-h', h('b', prenom(c.par)), h('small', ago(c.t)),
      c.par === S.uid || S.admin ? h('button.icon-btn.sm', { type: 'button', title: 'Supprimer', 'aria-label': 'Supprimer ce commentaire', onclick: async () => {
        if (await confirmBox('Supprimer ce commentaire ?', { ok: 'Supprimer', danger: true })) del(`dev/comsRendus/${tid}/${rid}/${c.cid}`).catch((e) => toast(frError(e), 'bad'));
      } }, ic('trash')) : null),
      h('div.com-t', { html: linkify(c.texte || '') }),
      reactions(`dev/comsRendus/${tid}/${rid}/${c.cid}/reac`, c.reac, { quoi: 'ce commentaire' })))));
  };
  el.maj = (v, charge) => {
    L = Object.entries(v || {}).map(([cid, c]) => ({ cid, ...c })).sort((a, b) => (a.t || 0) - (b.t || 0));
    if (ouvert === null && charge) { const P = plis(); ouvert = rid in P ? !!P[rid] : L.length <= 2; }
    dessiner();
  };
  return el;
}

/* Temps passé : deux cases heures / minutes (jusqu'à 24 h, à la minute près ; 0 = pas précisé).
   el.minutes() donne le total en minutes, el.reset() vide les cases. Sert aussi au temps de préparation d'une tâche. */
export function jauge(minutes = 0, label = 'Temps passé sur ce travail') {
  let m = Math.max(0, Math.min(1440, Math.round(minutes) || 0));
  const fH = h('input.jauge-n', { type: 'number', min: 0, max: 24, step: 1, inputmode: 'numeric', 'aria-label': 'Heures', placeholder: '0' });
  const fM = h('input.jauge-n', { type: 'number', min: 0, max: 59, step: 1, inputmode: 'numeric', 'aria-label': 'Minutes', placeholder: '0' });
  /* zéro = case vide (le « 0 » grisé reste visible) ; une case n'est réécrite que si besoin, pour ne pas gêner la frappe */
  const show = () => { const hv = m >= 60 ? String(Math.floor(m / 60)) : '', mv = m % 60 ? String(m % 60) : ''; if (fH.value !== hv) fH.value = hv; if (fM.value !== mv) fM.value = mv; };
  const fromNum = () => { const hh = Math.max(0, Math.floor(Number(fH.value) || 0)), mm = Math.max(0, Math.floor(Number(fM.value) || 0)); m = Math.min(1440, hh * 60 + mm); };
  fH.addEventListener('input', fromNum); fM.addEventListener('input', fromNum);
  fH.addEventListener('change', show); fM.addEventListener('change', show); // 90 min devient 1 h 30
  show();
  const el = h('div.field.jauge-f', { role: 'group', 'aria-label': label }, h('span.lab', label),
    h('div.jauge-man', fH, h('span', 'h'), fM, h('span', 'min')),
    h('small.muted', 'Ce temps compte dans l’avancée de la semaine de l’équipe.'));
  el.minutes = () => m;
  el.reset = () => { m = 0; show(); };
  return el;
}

/* Une fiche idée rendue : son titre, son état, et le lien vers la boîte à idées. */
function ideeRendu(r) {
  const i = S.idees?.[r.idee];
  if (!i && S.idees && can('idees')) return h('div.msg-b.muted', `Fiche « ${r.texte || 'idée'} » (supprimée de la boîte à idées)`);
  return h('a.idea-chip', { href: '#/idees/' + r.idee }, ic(i?.type === 'bug' ? 'bug' : 'bulb'), h('span', h('b', i?.titre || r.texte || 'Fiche idée'), i?.texte ? h('small', i.texte.length > 140 ? i.texte.slice(0, 140) + '…' : i.texte) : null), ic('right'));
}

/* Modifier son propre rendu après l'avoir envoyé : texte, lien, fichiers (en retirer, en ajouter). */
function editRendu(tid, r) {
  const t = S.taches?.[tid] || {};
  const fTxt = area({ value: r.texte || '', rows: 4, maxlength: 8000 });
  const fLink = input({ type: 'url', value: r.lien || '', placeholder: 'https://… (facultatif)' });
  const keep = { ...(r.pj || {}) }, removed = [];
  const tiles = h('div');
  const drawTiles = () => fill(tiles, Object.keys(keep).length ? h('div.ftiles', Object.entries(keep).map(([id, m]) => fileTile(id, m, { onRemove: () => { delete keep[id]; removed.push(id); drawTiles(); } }))) : null);
  drawTiles();
  const pick = picker({ label: 'Ajouter des fichiers' });
  const bar = progressBar(); bar.hidden = true;
  const fDur = jauge(r.duree || 0);
  modal({ title: 'Modifier mon rendu', wide: true, body: h('div.form', field('Texte', fTxt), h('div.field', h('span.lab', 'Fichiers'), tiles, pick.el), field('Lien', fLink), fDur, bar), actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: 'Enregistrer', kind: 'primary', onClick: async () => {
      const texte = fTxt.value.trim(), lien = fLink.value.trim(), files = pick.files();
      if (lien && !/^https?:\/\//.test(lien)) throw new Error('Le lien doit commencer par https://');
      if (!texte && !lien && !files.length && !Object.keys(keep).length) throw new Error('Ton rendu serait vide : supprime-le plutôt.');
      bar.hidden = !files.length;
      const pj = { ...keep, ...(files.length ? await uploadAll(files, { bar: bar.set }) : {}) };
      const nr = { par: r.par, type: 'envoi', t: r.t, modif: TS() };
      if (texte) nr.texte = texte; if (lien) nr.lien = lien; if (Object.keys(pj).length) nr.pj = pj;
      if (fDur.minutes()) nr.duree = fDur.minutes();
      await put(`dev/rendus/${tid}/${r.id}`, nr);
      for (const fid of removed) await del('dev/pj/' + fid).catch(() => {});
      if (etatDe(t, S.uid) !== 'valide') await put(`dev/taches/${tid}/suivi/${S.uid}`, { etat: 'rendu', t: TS() });
      toast('Rendu modifié', 'good');
    } }
  ] });
}

/* Le formulaire de rendu (personne à qui la tâche est confiée). */
function composer(t, tid, draft) {
  const att = Object.keys(t.attendu || {});
  const accept = att.includes('fichier') || !att.length ? '' : att.filter((a) => ACCEPT[a] !== undefined).map((a) => ACCEPT[a]).join(',');
  const fTxt = area({ rows: 3, placeholder: att.includes('texte') ? 'Ton texte, ou un mot pour l’administrateur' : 'Un mot pour l’administrateur (facultatif)', maxlength: 8000 });
  const fLink = input({ type: 'url', placeholder: 'https://… (facultatif)' });
  if (draft) { fTxt.value = draft.texte || ''; fLink.value = draft.lien || ''; }
  const pick = picker({ accept, label: att.includes('image') && !att.includes('fichier') ? 'Ajouter des images' : att.includes('son') && !att.includes('fichier') ? 'Ajouter des sons' : 'Ajouter des fichiers' });
  const bar = progressBar(); bar.hidden = true;
  const fDur = jauge(draft?.duree || 0);
  const send = h('button.btn.primary', { type: 'button', onclick: async () => {
    const files = pick.files(), texte = fTxt.value.trim(), lien = fLink.value.trim();
    if (!files.length && !texte && !lien) { toast('Ajoute un fichier, un texte ou un lien.', 'bad'); return; }
    if (lien && !/^https?:\/\//.test(lien)) { toast('Le lien doit commencer par https://', 'bad'); return; }
    send.disabled = true; send.classList.add('busy'); bar.hidden = false; bar.set(0);
    try {
      const pj = files.length ? await uploadAll(files, { bar: bar.set }) : null;
      const r = { par: S.uid, type: 'envoi', t: TS() };
      if (texte) r.texte = texte; if (lien) r.lien = lien; if (pj) r.pj = pj;
      if (fDur.minutes()) r.duree = fDur.minutes();
      await put(`dev/rendus/${tid}/${newKey('dev/rendus/' + tid)}`, r);
      await put(`dev/taches/${tid}/suivi/${S.uid}`, { etat: 'rendu', t: TS() });
      fTxt.value = ''; fLink.value = ''; pick.clear(); fDur.reset();
      toast('Travail envoyé à l’administrateur', 'good');
    } catch (e) { toast(frError(e), 'bad'); }
    finally { send.disabled = false; send.classList.remove('busy'); bar.hidden = true; }
  } }, ic('send'), 'Envoyer mon travail');
  const title = h('h2.card-t'), noteSlot = h('div');
  const box = h('section.card#composer', title, noteSlot,
    field('Texte', fTxt), pick.el, att.includes('lien') || !att.length ? field('Lien', fLink) : null, fDur, bar,
    h('div.form-foot', can('idees') ? h('button.btn.ghost', { type: 'button', onclick: () => nouvelleIdee({ tache: tid }) }, ic('bulb'), 'Rendre une fiche idée') : null, send));
  box.__draft = () => ({ texte: fTxt.value, lien: fLink.value, duree: fDur.minutes() });
  box.__state = (st) => {
    title.textContent = st === 'a_revoir' ? 'Renvoyer une version corrigée' : 'Rendre mon travail';
    fill(noteSlot, st === 'a_faire' ? h('div.note', ic('info'), h('span', 'Tu commences ? Dis-le à l’administrateur : '), h('button.btn.sm.ghost', { onclick: () => put(`dev/taches/${tid}/suivi/${S.uid}`, { etat: 'en_cours', t: TS() }).catch((e) => toast(frError(e), 'bad')) }, 'Je m’y mets')) : null);
  };
  return box;
}

/* L'administrateur valide le travail d'une personne, ou demande des corrections. */
function review(t, tid, uid, ok) {
  const fTxt = area({ rows: 4, placeholder: ok ? 'Un mot pour le remercier (facultatif)' : 'Ce qu’il faut corriger', maxlength: 8000 });
  modal({ title: ok ? `Valider le travail de ${prenom(uid)}` : `Demander des corrections à ${prenom(uid)}`, body: h('div.form', field('Message', fTxt)), actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: ok ? 'Valider' : 'Envoyer', kind: ok ? 'good' : 'primary', onClick: async () => {
      const texte = fTxt.value.trim();
      if (!ok && !texte) throw new Error('Explique ce qu’il faut corriger.');
      const r = { par: S.uid, type: 'avis', pour: uid, ok, t: TS() }; if (texte) r.texte = texte;
      await put(`dev/rendus/${tid}/${newKey('dev/rendus/' + tid)}`, r);
      await put(`dev/taches/${tid}/suivi/${uid}`, { etat: ok ? 'valide' : 'a_revoir', t: TS() });
      const nt = S.taches[tid];
      if (ok && nt && Object.keys(nt.pour || {}).every((u) => u === uid || etatDe(nt, u) === 'valide')) await patch('dev/taches/' + tid, { fini: true, rouverte: null });
      toast(ok ? 'Travail validé' : 'Demande envoyée', 'good');
    } }
  ] });
}

async function removeRendu(tid, r) {
  if (!(await confirmBox('Supprimer ce rendu et ses fichiers ?', { ok: 'Supprimer', danger: true }))) return;
  try {
    await del(`dev/rendus/${tid}/${r.id}`);
    await del(`dev/comsRendus/${tid}/${r.id}`).catch(() => {});
    if (S.regles.reactions) await del(`dev/reacRendus/${tid}/${r.id}`).catch(() => {});
    for (const fid of Object.keys(r.pj || {})) await del('dev/pj/' + fid).catch(() => {});
    toast('Rendu supprimé');
  } catch (e) { toast(frError(e), 'bad'); }
}

async function removeTask(tid) {
  const t = S.taches[tid];
  if (!(await confirmBox(`Supprimer la tâche « ${t.titre} », ses rendus et tous leurs fichiers ?`, { ok: 'Supprimer', danger: true }))) return;
  try {
    const R = (await val('dev/rendus/' + tid)) || {};
    const files = [...Object.keys(t.pj || {}), ...Object.values(R).flatMap((r) => Object.keys(r.pj || {}))];
    for (const f of files) await del('dev/pj/' + f).catch(() => {});
    await del('dev/comsRendus/' + tid).catch(() => {});
    if (S.regles.reactions) await del('dev/reacRendus/' + tid).catch(() => {});
    await del('dev/rendus/' + tid); await del('dev/taches/' + tid);
    location.hash = '#/taches'; toast('Tâche supprimée');
  } catch (e) { toast(frError(e), 'bad'); }
}

/* Création ou modification d'une tâche (administrateur). */
/* Rouvrir une tâche terminée : elle repasse en cours et se modifie de nouveau ; le travail déjà validé de chacun le reste
   (« Demander des corrections » reste possible). « Terminer » la clôture de nouveau. */
async function rouvrir(t, tid) {
  try { await patch('dev/taches/' + tid, { fini: false, rouverte: true }); toast('Tâche rouverte : elle se modifie de nouveau', 'good'); } catch (e) { toast(frError(e), 'bad'); }
}

export function editTask(tid, preset = {}) {
  if (tid && S.taches?.[tid] && verrouille(S.taches[tid], groupeTache(S.taches[tid]) === 'fini')) { toast('Tâche clôturée : rouvre-la pour la modifier.', 'bad'); return; }
  const t = tid ? S.taches[tid] : { titre: '', texte: '', jeu: preset.jeu || jeuxList()[0]?.id || '', pour: {}, attendu: {}, priorite: 'normale', ...preset };
  const fTitre = input({ value: t.titre, maxlength: 140, placeholder: 'Ex. : dessiner le portrait de Pascale en colère' });
  const fTexte = area({ value: t.texte || '', rows: 6, maxlength: 8000, placeholder: 'Ce qu’il faut faire, les détails, les dimensions…' });
  const fJeu = jeuSelect(t.jeu, 'Aucune catégorie');
  const majOpts = () => [['', 'Aucune'], ...Object.entries(S.majs || {}).filter(([, m]) => !fJeu.value || m.jeu === fJeu.value).map(([id, m]) => [id, m.nom])];
  let fMaj = select(majOpts(), t.majId || '');
  const majField = field('Mise à jour', fMaj);
  fJeu.onchange = () => { const n = select(majOpts(), ''); fMaj.replaceWith(n); fMaj = n; };
  const people = membresList();
  const fPour = chips(people.map((m) => [m.id, m.nom]), Object.keys(t.pour || {}));
  const fAtt = chips(ATTENDUS, Object.keys(t.attendu || {}));
  const fDue = input({ type: 'date', value: t.echeance || '' });
  const fPrio = chips([['normale', 'Normale'], ['haute', 'Prioritaire', 'fire']], [t.priorite || 'normale'], { single: true });
  let keep = { ...(t.pj || {}) };
  const oldList = h('div.ftiles');
  const drawOld = () => fill(oldList, ...Object.entries(keep).map(([id, m]) => fileTile(id, m, { onRemove: () => { delete keep[id]; drawOld(); } })));
  drawOld();
  const pick = picker({ label: 'Joindre des fichiers de référence' });
  const bar = progressBar(); bar.hidden = true;
  const fDur = jauge(t.dureeCreation || 0, 'Temps passé à préparer cette tâche');
  const body = h('div.form', field('Titre', fTitre), field('Consignes', fTexte, 'Mise en forme : - liste, **gras**, [texte](https://lien).'),
    h('div.form-2', field('Catégorie', fJeu), majField),
    h('div.field', h('span.lab', 'Confier à'), people.length ? fPour : h('p.muted.small', 'Personne dans l’équipe pour l’instant.')),
    h('div.field', h('span.lab', 'À rendre'), fAtt),
    h('div.form-2', field('Échéance', fDue), h('div.field', h('span.lab', 'Priorité'), fPrio)),
    h('div.field', h('span.lab', 'Fichiers de référence'), oldList, pick.el), fDur, bar);
  modal({ title: tid ? 'Modifier la tâche' : 'Nouvelle tâche', wide: true, body, actions: [
    { label: 'Annuler', kind: 'ghost' },
    { label: tid ? 'Enregistrer' : 'Créer la tâche', kind: 'primary', onClick: async () => {
      const titre = fTitre.value.trim(); if (!titre) throw new Error('Donne un titre à la tâche.');
      const files = pick.files(); bar.hidden = !files.length;
      const added = files.length ? await uploadAll(files, { bar: bar.set }) : {};
      const pour = Object.fromEntries(fPour.values().map((u) => [u, true]));
      const data = { titre, texte: fTexte.value.trim(), jeu: fJeu.value || null, majId: fMaj.value || null, pour, attendu: Object.fromEntries(fAtt.values().map((a) => [a, true])),
        echeance: fDue.value || null, priorite: fPrio.values()[0] || 'normale', pj: { ...keep, ...added }, dureeCreation: fDur.minutes() || null, modif: TS() };
      if (!Object.keys(data.pj).length) data.pj = null;
      if (tid) {
        for (const fid of Object.keys(t.pj || {})) if (!keep[fid]) await del('dev/pj/' + fid).catch(() => {});
        const suivi = { ...(t.suivi || {}) }; for (const u of Object.keys(suivi)) if (!pour[u]) suivi[u] = null;
        await patch('dev/taches/' + tid, { ...data, suivi: Object.values(suivi).some(Boolean) ? Object.fromEntries(Object.entries(suivi).filter(([, v]) => v)) : null });
        toast('Tâche enregistrée', 'good');
      } else {
        const k = newKey('dev/taches');
        await put('dev/taches/' + k, { ...data, t: TS(), par: S.uid });
        location.hash = '#/taches/' + k;
        toast(Object.keys(pour).length ? `Tâche confiée à ${Object.keys(pour).map(prenom).join(', ')}` : 'Tâche créée', 'good');
      }
    } }
  ] });
}
