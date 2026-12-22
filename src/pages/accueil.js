/* Accueil : boutons pour jouer, mes tâches, joueurs en direct, prochaine mise à jour, derniers messages et idées. */
import { S, onState, can, jeuxList, groupeTache, etatDe, ETATS, prenom, roleLabel, membresList } from '../state.js';
import { icon } from '../icons.js';
import { watch, query, orderByKey, startAt, val } from '../fb.js';
import { h, ic, pill, ago, dueInfo, fmtLongDay, plural, linkify, fill, modal } from '../ui.js';
import { avatar, card, jeuTag, counter } from './common.js';
import { aTraiter, limite } from './retours.js';
import { lundi, semainePrec, fmtDuree, NB_SEMAINES } from '../activite.js';

/* Avancée de la semaine (toute l'équipe), et ce que chacun a fait derrière un bouton. Pas de classement ni de points. */
let semaine = '';
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const jourCourt = (cle, plus = 0) => { const [y, m, d] = cle.split('-').map(Number); const x = new Date(y, m - 1, d + plus); return `${x.getDate()} ${MOIS[x.getMonth()]}`; };
const nomSemaine = (cle) => (cle === lundi(Date.now()) ? 'Cette semaine' : cle === semainePrec(lundi(Date.now())) ? 'La semaine dernière' : `Semaine du ${jourCourt(cle)}`);
function avancee(redraw) {
  const now = lundi(Date.now()), plusVieille = semainePrec(now, NB_SEMAINES - 1);
  if (!semaine || semaine > now || semaine < plusVieille) semaine = now;
  const A = (S.admin && S.activiteLocale) || S.activite || {};
  const w = A[semaine] || { e: {}, p: {} }, e = w.e || {};
  const n = (v) => String(v || 0);
  const detail = () => {
    const gens = membresList().map((m) => ({ ...m, x: w.p?.[m.id] })).sort((a, b) => (!!b.x - !!a.x) || String(a.nom).localeCompare(b.nom, 'fr'));
    const morceaux = (x) => [x.temps ? `${fmtDuree(x.temps)} de travail` : '', x.rendus ? plural(x.rendus, 'travail rendu', 'travaux rendus') : '', x.valides ? plural(x.valides, 'travail validé', 'travaux validés') : '',
      x.idees ? plural(x.idees, 'idée ou bug', 'idées ou bugs') : '', x.coms ? plural(x.coms, 'commentaire', 'commentaires') : '', x.messages ? plural(x.messages, 'message', 'messages') : ''].filter(Boolean);
    modal({ title: `${nomSemaine(semaine)} : ce que chacun a fait`, body: h('div.wk-gens', gens.map((m) => {
      const l = m.x ? morceaux(m.x) : [];
      return h('div.wk-p' + (l.length ? '' : '.rien'), avatar(m.id, 'sm'), h('div', h('b', prenom(m.id)), l.length ? h('div.wk-chips', l.map((t) => h('span.wk-chip', t))) : h('small.muted', 'Rien cette semaine')));
    })) });
  };
  const nav = (d) => { semaine = d < 0 ? semainePrec(semaine) : semainePrec(semaine, -1); redraw(); };
  return h('section.card.wk',
    h('div.wk-head', h('h2.card-t', 'Avancée de l’équipe'),
      h('div.wk-nav', h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Semaine précédente', disabled: semaine <= plusVieille, onclick: () => nav(-1), html: icon('left') }),
        h('span', { title: `du ${jourCourt(semaine)} au ${jourCourt(semaine, 6)}` }, nomSemaine(semaine)),
        h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Semaine suivante', disabled: semaine >= now, onclick: () => nav(1), html: icon('right') }))),
    h('div.wk-tiles',
      h('div.wk-t', ic('clock'), h('b', e.temps ? fmtDuree(e.temps) : '0'), h('span', 'de travail')),
      h('div.wk-t', ic('bulb'), h('b', n(e.idees)), h('span', (e.idees || 0) > 1 ? 'nouvelles idées' : 'nouvelle idée')),
      h('div.wk-t', ic('tasks'), h('b', n(e.rendus)), h('span', (e.rendus || 0) > 1 ? 'travaux rendus' : 'travail rendu')),
      h('div.wk-t', ic('flag'), h('b', n(e.majs)), h('span', (e.majs || 0) > 1 ? 'mises à jour sorties' : 'mise à jour sortie'))),
    h('button.btn.ghost.wk-btn', { type: 'button', onclick: detail }, ic('users'), 'Ce que chacun a fait'),
    S.admin && S.activiteErreur ? h('div.note.warn', ic('info'), h('span', 'Les autres ne voient pas encore ce bilan : colle les nouvelles règles dans Firebase (regles-firebase.json).')) : null);
}

export function render(view) {
  const stops = [];
  let players = null, fbStats = null, retOpen = [];
  let quittee = false; // page quittée : une lecture encore en cours ne doit pas redessiner l'accueil par-dessus la page suivante
  const draw = () => {
    if (quittee) return;
    const me = S.me || {};
    const games = jeuxList();
    const T = Object.entries(S.taches || {}).map(([id, t]) => ({ id, ...t }));
    const mine = T.filter((t) => t.pour?.[S.uid] && groupeTache(t) !== 'fini' && etatDe(t, S.uid) !== 'valide')
      .sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'));
    const toCheck = S.admin ? T.filter((t) => groupeTache(t) === 'rendu') : [];
    const pending = S.admin ? Object.entries(S.demandes || {}).filter(([u, d]) => !d.refus && !S.membres[u]) : [];

    const play = games.flatMap((g) => Object.entries(g.liens || {}).filter(([, l]) => l.jouer && l.url).sort((a, b) => (a[1].ordre ?? 9) - (b[1].ordre ?? 9))
      .map(([, l]) => h('a.playcard', { href: l.url, target: '_blank', rel: 'noopener', style: { '--c': g.couleur || '#e8692c' } },
        h('span.pc-play', ic('play')), h('span.pc-t', h('small', g.nom), h('b', l.nom), l.desc ? h('span', l.desc) : null), ic('external', 'pc-ext'))));

    const taskRow = (t) => {
      const d = dueInfo(t.echeance), e = etatDe(t, S.uid);
      return h('a.row', { href: '#/taches/' + t.id }, h('span.row-main', h('b', t.titre), h('span.row-sub', jeuTag(t.jeu), d ? h('span' + (d.late ? '.late' : ''), ic('clock'), d.late ? 'en retard' : d.label) : null)),
        S.admin ? h('span.avs', Object.keys(t.pour || {}).slice(0, 4).map((u) => avatar(u, 'xs'))) : pill(ETATS[e][0], ETATS[e][1]));
    };
    const blocks = [avancee(draw)];
    if (S.admin) {
      if (retOpen.length) {
        const late = retOpen.filter((r) => limite(r.t || 0) < Date.now()).length;
        blocks.push(card('Demandes sur les données', h('div.note' + (late ? '.warn' : ''), ic('lock'), h('span', `${plural(retOpen.length, 'joueur a', 'joueurs ont')} fait une demande sur ses données depuis le formulaire${late ? ` (${late} en retard)` : ''}. Le formulaire promet une réponse sous un mois.`)),
          h('a.more', { href: '#/retours/ret' }, 'Voir les demandes', ic('right'))));
      }
      if (pending.length) blocks.push(card('Demandes d’accès', h('p.muted', plural(pending.length, 'personne attend', 'personnes attendent') + ' que tu valides son compte.'),
        h('div.rows', pending.map(([u, d]) => h('a.row', { href: '#/equipe' }, h('span.row-main', h('b', d.nom), h('span.row-sub', d.email || '')), h('span.btn.sm.primary', 'Voir'))))));
      blocks.push(card('À vérifier', toCheck.length ? h('div.rows', toCheck.slice(0, 6).map(taskRow)) : h('p.muted', 'Aucun rendu en attente. Tu peux créer une tâche depuis la page Tâches.'),
        h('a.more', { href: '#/taches' }, 'Toutes les tâches', ic('right'))));
    }
    if (!S.admin || mine.length) blocks.push(card('Mes tâches', mine.length ? h('div.rows', mine.slice(0, 6).map(taskRow)) : h('p.muted', 'Aucune tâche pour toi en ce moment.'), h('a.more', { href: '#/taches' }, 'Voir les tâches', ic('right'))));

    if (can('stats')) {
      const p = players;
      blocks.push(card('Joueurs de Clash of Cab’s', p ? h('div.mini-tiles',
        h('div.mt.hero', h('b', String(p.live)), h('span', 'en train de jouer')), h('div.mt', h('b', String(p.today)), h('span', 'aujourd’hui')), h('div.mt', h('b', String(p.week)), h('span', 'sur 7 jours')))
        : h('p.muted', 'Chargement…'), h('a.more', { href: '#/stats' }, 'Toutes les statistiques', ic('right'))));
    }
    const majs = Object.entries(S.majs || {}).map(([id, m]) => ({ id, ...m }));
    const next = majs.filter((m) => !m.sortie).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.ordre ?? 9) - (b.ordre ?? 9))[0];
    if (next) {
      const objs = Object.values(next.objectifs || {}), done = objs.filter((o) => o.statut === 'fait').length;
      const d = dueInfo(next.date);
      blocks.push(card('Prochaine mise à jour', h('div.maj-mini', h('b', next.nom), jeuTag(next.jeu), d ? h('span.muted', ` · prévue ${d.label}`) : null),
        objs.length ? [h('div.progress.big', h('i', { style: { width: Math.round((100 * done) / objs.length) + '%' } })), h('p.muted', `${done} objectif${done > 1 ? 's' : ''} atteint${done > 1 ? 's' : ''} sur ${objs.length}`)] : h('p.muted', S.admin ? 'Aucun objectif écrit pour l’instant.' : 'Les objectifs arrivent bientôt.'),
        h('a.more', { href: '#/objectifs' }, 'Voir les objectifs', ic('right'))));
    }
    if (can('retours') && fbStats) {
      blocks.push(card('Retours du formulaire', h('div.mini-tiles', h('div.mt', h('b', String(fbStats.n)), h('span', 'avis')), h('div.mt', h('b', fbStats.avg ? fbStats.avg.toFixed(1).replace('.', ',') : '–'), h('span', 'note moyenne / 10')), h('div.mt', h('b', String(fbStats.tr)), h('span', 'fiches photo'))),
        h('a.more', { href: '#/retours' }, 'Lire les retours', ic('right'))));
    }
    if (can('chat')) {
      const msgs = Object.values(S.chat || {}).sort((a, b) => a.t - b.t).slice(-3);
      blocks.push(card('Chat', msgs.length ? h('div.chat-mini', msgs.map((m) => h('div.cm', avatar(m.par, 'xs'), h('div', h('b', prenom(m.par)), h('span', { html: linkify(m.texte.length > 140 ? m.texte.slice(0, 140) + '…' : m.texte) }))))) : h('p.muted', 'Personne n’a encore écrit.'),
        h('a.more', { href: '#/chat' }, 'Ouvrir le chat', ic('right'))));
    }
    if (can('idees')) {
      const ids = Object.entries(S.idees || {}).map(([id, i]) => ({ id, ...i })).sort((a, b) => b.t - a.t).slice(0, 3);
      blocks.push(card('Idées et bugs', ids.length ? h('div.rows', ids.map((i) => h('a.row', { href: '#/idees/' + i.id }, ic(i.type === 'bug' ? 'bug' : 'bulb'), h('span.row-main', h('b', i.titre), h('span.row-sub', `${prenom(i.par)} · ${ago(i.t)}`))))) : h('p.muted', 'Rien pour l’instant.'),
        h('a.more', { href: '#/idees' }, 'Voir tout', ic('right'))));
    }
    const team = membresList();
    blocks.push(card('L’équipe', h('div.team-mini', team.slice(0, 12).map((m) => h('span.tm', avatar(m.id), h('small', prenom(m.id))))), h('a.more', { href: '#/equipe' }, plural(team.length, 'membre', 'membres'), ic('right'))));

    fill(view, 
      h('header.hello', h('div', h('h1', `Bonjour ${prenom(S.uid)} !`), h('p.sub', `${fmtLongDay(Date.now())} · ${roleLabel(me)}`))),
      play.length ? h('section.play', h('h2.sec-t', 'Jouer'), h('div.playgrid', play)) : null,
      h('div.dash', blocks));
  };

  if (can('stats')) {
    const from = (Date.now() - 7 * 864e5).toString(36);
    stops.push(watch('s', (all) => {
      const now = Date.now(), d0 = new Date(); d0.setHours(0, 0, 0, 0);
      const S7 = Object.values(all || {}).filter((s) => s && s.p && s.t0 && !s.adm);
      players = { live: new Set(S7.filter((s) => now - s.t1 < 75000).map((s) => s.p)).size, today: new Set(S7.filter((s) => s.t1 >= d0.getTime()).map((s) => s.p)).size, week: new Set(S7.map((s) => s.p)).size };
      draw();
    }, orderByKey(), startAt(from)));
  }
  if (can('retours')) {
    Promise.all([val('fb'), val('tr')]).then(([fb, tr]) => {
      const F = Object.values(fb || {}), notes = F.filter((f) => typeof f.note === 'number').map((f) => f.note);
      fbStats = { n: F.length, avg: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 0, tr: Object.keys(tr || {}).length };
      draw();
    }).catch(() => {});
  }
  if (S.admin) val('ret').then((r) => { retOpen = aTraiter(r); draw(); }).catch(() => {});
  stops.push(onState(draw));
  const tick = setInterval(draw, 60000);
  draw();
  return () => { quittee = true; stops.forEach((f) => f()); clearInterval(tick); };
}
