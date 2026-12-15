/* Statistiques des joueurs de Clash of Cab's : les fiches anonymes envoyées par le jeu (src/core/stats.js du jeu),
   lues en direct. Même calcul que la page stats.html du jeu, sans avoir besoin du secret de la base. */
import { watch, orderByKey, startAt } from '../fb.js';
import { h, ic, esc, seg, fill } from '../ui.js';
import { head } from './common.js';

const LIVE_S = 75, DAY = 864e5;
const PH = { intro: 'Intro', demarches: 'Démarches', rempl: 'Remplaçant', assist: 'Assistant', titulaire: 'Titulaire' };
const SCR = { chargement: 'Chargement', title: 'Écran titre', intro: 'Intro', town: 'En ville', cabinet: 'Au cabinet', ordre: 'À l’Ordre', interior: 'Dans un bâtiment', donjon: 'Au cachot', tribunal: 'Au tribunal' };
const med = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const dur = (s) => { s = Math.round(s || 0); if (s < 60) return s + ' s'; const m = Math.round(s / 60); if (m < 60) return m + ' min'; return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const when = (t) => { const s = (Date.now() - t) / 1000; if (s < 90) return 'à l’instant'; if (s < 3600) return 'il y a ' + Math.round(s / 60) + ' min'; if (s < DAY / 1000) return 'il y a ' + Math.round(s / 3600) + ' h'; return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const short = (p) => '#' + esc(String(p || '?').slice(0, 5));
const stage = (s) => (s.fin ? 'Jeu terminé' : s.ph === 'rempl' ? `Remplaçant, mois ${+s.mr || 0}` : PH[s.ph] || '—');
const dev = (s) => `${esc(s.d || '?')} · ${esc(s.os || '?')}${s.inst ? ' <span class="tag plain">appli</span>' : ''}`;

export function render(view) {
  let days = 7, withAdmin = false, all = {}, stop = null, state = 'connexion…';
  const live = h('span.live', h('i'), h('span', state));
  const body = h('div.st');
  const tip = h('div.st-tip');
  const subscribe = () => {
    stop?.();
    const from = days ? (Date.now() - days * DAY).toString(36) : '';
    stop = watch('s', (v, _, e) => {
      if (e) { fill(body, h('div.empty', ic('lock'), h('b', 'Accès refusé'), h('p', 'Les règles de la base ne permettent pas encore de lire les statistiques. L’administrateur doit coller le nouveau fichier de règles dans Firebase.'))); return; }
      all = v || {}; live.classList.remove('off'); live.lastChild.textContent = 'en direct · ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); draw();
    }, ...(from ? [orderByKey(), startAt(from)] : []));
  };
  const range = seg([[1, '24 h'], [7, '7 jours'], [30, '30 jours'], [0, 'Tout']], days, (v) => { days = +v; subscribe(); });
  const mine = h('label.check', h('input', { type: 'checkbox', onchange: (e) => { withAdmin = e.target.checked; draw(); } }), 'inclure le mode admin');
  fill(view, head('Statistiques', 'Les joueurs de Clash of Cab’s en direct (version promo). Aucun nom n’est envoyé : un numéro anonyme par appareil.'),
    h('div.toolbar', range, mine, live), body, tip);

  function draw() {
    const now = Date.now();
    const S = Object.values(all).filter((s) => s && s.p && s.t0 && (withAdmin || !s.adm));
    const P = {};
    for (const s of S) {
      const p = (P[s.p] ||= { id: s.p, ss: [], first: s.t0, time: 0, latest: null, newcomer: false });
      p.ss.push(s); p.first = Math.min(p.first, s.t0); p.time += s.a || 0;
      if (!p.latest || s.t1 > p.latest.t1) p.latest = s;
      if (s.n === 1) p.newcomer = true;
    }
    const players = Object.values(P);
    const liveS = S.filter((s) => now - s.t1 < LIVE_S * 1000).sort((a, b) => a.t0 - b.t0);
    const durs = S.filter((s) => (s.a || 0) >= 5).map((s) => s.a);
    const totalTime = S.reduce((a, s) => a + (s.a || 0), 0);
    const back = players.filter((p) => new Set(p.ss.map((s) => dayKey(s.t0))).size >= 2).length;
    const stuck = S.filter((s) => s.scr === 'chargement' && now - s.t1 > LIVE_S * 1000).length;
    const crashed = S.filter((s) => s.crash).length;
    const tiles = [
      ['hero', liveS.length, 'en train de jouer', 'Jeu à l’écran en ce moment'],
      ['', players.length, 'joueurs', 'Appareils différents sur la période'],
      ['', players.filter((p) => p.newcomer).length, 'nouveaux joueurs', 'Premier lancement du jeu pendant la période'],
      ['', S.length, 'sessions', 'Lancements du jeu'],
      ['', dur(med(durs)), 'session médiane', 'La moitié des sessions durent plus, l’autre moins (jeu à l’écran)'],
      ['', dur(players.length ? totalTime / players.length : 0), 'par joueur', 'Temps de jeu moyen d’un joueur sur la période'],
      ['', dur(totalTime), 'temps total', 'Temps de jeu cumulé de tous les joueurs'],
      ['', pct(back, players.length) + ' %', 'sont revenus', `Joueurs venus au moins 2 jours différents (${back} sur ${players.length})`],
      ['', pct(stuck, S.length) + ' %', 'bloqués au chargement', `Sessions fermées avant l’écran titre (${stuck}) : abandon ou plantage`],
      ['', pct(crashed, S.length) + ' %', 'après un plantage', `Lancements dont le précédent s’était arrêté brutalement (${crashed})`]
    ].map(([c, v, l, t]) => `<div class="tile ${c}" data-tip="${esc(t)}"><b>${v}</b><span>${l}</span></div>`).join('');

    let daysHtml, daysSub;
    if (days === 1) {
      const hrs = []; for (let i = 23; i >= 0; i--) hrs.push({ t: now - i * 36e5, set: new Set() });
      for (const s of S) { const i = 23 - Math.floor((now - s.t0) / 36e5); if (i >= 0 && i < 24) hrs[i].set.add(s.p); }
      daysSub = 'Joueurs différents, heure par heure (24 dernières heures).';
      daysHtml = cols(hrs.map((x) => ({ v: x.set.size, lab: new Date(x.t).getHours() + ' h', tip: `${new Date(x.t).getHours()} h : ${x.set.size} joueur(s)` })), 3);
    } else {
      const nDays = days || Math.max(1, Math.min(60, Math.ceil((now - Math.min(now, ...S.map((s) => s.t0))) / DAY)));
      const list = []; for (let i = nDays - 1; i >= 0; i--) list.push(dayKey(now - i * DAY));
      const per = Object.fromEntries(list.map((d) => [d, new Set()]));
      for (const s of S) per[dayKey(s.t0)]?.add(s.p);
      daysSub = 'Joueurs différents qui ont lancé le jeu chaque jour.';
      daysHtml = cols(list.map((d) => { const [, m, j] = d.split('-'); return { v: per[d].size, lab: `${+j}/${+m}`, tip: `${+j}/${+m} : ${per[d].size} joueur(s)` }; }), Math.ceil(list.length / 10));
    }
    const B = [[0, 60, '< 1 min'], [60, 300, '1–5'], [300, 900, '5–15'], [900, 1800, '15–30'], [1800, 3600, '30–60'], [3600, 1e9, '> 1 h']];
    const dursHtml = S.length ? cols(B.map(([a, b, l]) => { const n = S.filter((s) => (s.a || 0) >= a && (s.a || 0) < b).length; return { v: n, lab: l, tip: `${l === '< 1 min' || l === '> 1 h' ? l : l + ' min'} : ${n} session(s)` }; }), 1, true) : '<p class="muted">Pas encore de session.</p>';
    const H = Array.from({ length: 24 }, () => 0); for (const s of S) H[new Date(s.t0).getHours()]++;
    const hoursHtml = cols(H.map((v, x) => ({ v, lab: x + ' h', tip: `${x} h – ${x + 1} h : ${v} session(s)` })), 3);
    const best = players.map((p) => p.ss.reduce((b, s) => ({
      title: b.title || s.scr !== 'chargement', town: b.town || s.ph !== 'intro' || ['town', 'cabinet', 'ordre', 'interior'].includes(s.scr),
      dem: Math.max(b.dem, s.dem || 0), mr: Math.max(b.mr, s.mr || 0), decl: Math.max(b.decl, s.decl || 0), fin: b.fin || !!s.fin,
      rempl: b.rempl || ['rempl', 'assist', 'titulaire'].includes(s.ph), as: b.as || ['assist', 'titulaire'].includes(s.ph), tit: b.tit || s.ph === 'titulaire'
    }), { title: false, town: false, dem: 0, mr: 0, decl: 0, fin: false, rempl: false, as: false, tit: false }));
    const N = best.length, F = (f) => best.filter(f).length;
    const funnel = N ? [
      ['A lancé le jeu', N], ['A passé l’écran de chargement', F((b) => b.title)], ['Est arrivé en ville', F((b) => b.town)],
      ['Démarches terminées (5/5)', F((b) => b.dem >= 5)], ['Premier remplacement', F((b) => b.rempl)],
      ['3 mois de remplacement', F((b) => b.mr >= 3)], ['6 mois de remplacement', F((b) => b.mr >= 6)],
      ['Première 2035 déclarée', F((b) => b.decl >= 1)], ['12 mois de remplacement', F((b) => b.mr >= 12)],
      ['Assistanat', F((b) => b.as)], ['Cabinet à soi', F((b) => b.tit)], ['Jeu terminé', F((b) => b.fin)]
    ].map(([l, n]) => bar(l, pct(n, N), `<b>${pct(n, N)} %</b> · ${n}`, `${l} : ${n} joueur(s) sur ${N}`)).join('') : '<p class="muted">Pas encore de joueur.</p>';
    const L = players.map((p) => p.latest), sum = (k) => L.reduce((a, s) => a + (+s[k] || 0), 0);
    const R = [['Prises en charge (consultations)', sum('co'), sum('cn')], ['Questions des passants', sum('qo'), sum('qn')], ['Cotations NGAP', sum('no'), sum('nn')]];
    const learn = R.map(([l, ok, n]) => bar(l, pct(ok, n), n ? `<b>${pct(ok, n)} %</b> · ${n}` : '—', `${l} : ${ok} bonne(s) réponse(s) sur ${n}`)).join('')
      + '<div class="grp">Kinédex</div>' + bar('Cartes trouvées (moyenne sur 22)', pct(sum('kx') / (N || 1), 22), `<b>${(sum('kx') / (N || 1)).toFixed(1)}</b>`, 'Nombre moyen de cartes du Kinédex trouvées par joueur');
    const share = (title, key) => {
      const c = {}; for (const s of L) { const v = typeof key === 'function' ? key(s) : s[key] || '?'; c[v] = (c[v] || 0) + 1; }
      return `<div class="grp">${title}</div>` + Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => bar(esc(k), pct(n, N), `<b>${pct(n, N)} %</b> · ${n}`, `${k} : ${n} joueur(s)`)).join('');
    };
    const devices = N ? share('Type', 'd') + share('Système', 'os') + share('Navigateur', 'br') + share('Installé comme une appli', (s) => (s.inst ? 'oui' : 'non')) + share('Personnage', (s) => (s.g === 'f' ? 'fille' : 'garçon')) : '<p class="muted">Pas encore de joueur.</p>';
    players.sort((a, b) => b.latest.t1 - a.latest.t1);
    const nowHtml = liveS.length ? table(['Joueur', 'Appareil', 'Où', 'Étape', 'Mois', 'Session', 'Patients'],
      liveS.map((s) => [`<span class="dot"></span>${short(s.p)}${s.n === 1 ? ' <span class="tag plain">nouveau</span>' : ''}`, dev(s), esc(SCR[s.scr] || s.scr || '—'), stage(s), +s.mo || 0, dur((s.a || 0) + (now - s.t1) / 1000), +s.pat || 0]), [4, 5, 6])
      : '<p class="muted">Personne ne joue en ce moment.</p>';
    const playersHtml = players.length ? table(['Joueur', 'Dernière visite', 'Premier passage', 'Sessions', 'Temps de jeu', 'Étape', 'Bonnes réponses', 'Appareil'],
      players.map((p) => { const s = p.latest, n = (+s.cn || 0) + (+s.qn || 0), ok = (+s.co || 0) + (+s.qo || 0);
        return [(now - s.t1 < LIVE_S * 1000 ? '<span class="dot"></span>' : '') + short(p.id) + (s.adm ? ' <span class="tag plain">admin</span>' : ''), when(s.t1), when(p.first), p.ss.length, dur(p.time), stage(s), n ? `${pct(ok, n)} % (${n})` : '—', dev(s)]; }), [3, 4, 6])
      : '<p class="muted">Pas encore de joueur.</p>';
    body.innerHTML = `<div class="tiles">${tiles}</div>
      <section class="card"><h2 class="card-t">En train de jouer</h2><p class="muted small">Jeu à l’écran en ce moment (nouvelle reçue il y a moins de 75 s).</p><div class="scroll">${nowHtml}</div></section>
      <div class="st-grid">
        <section class="card w8"><h2 class="card-t">Joueurs par jour</h2><p class="muted small">${daysSub}</p>${daysHtml}</section>
        <section class="card w4"><h2 class="card-t">Durée des sessions</h2><p class="muted small">Temps passé jeu à l’écran, par session.</p>${dursHtml}</section>
        <section class="card w6"><h2 class="card-t">Progression dans le jeu</h2><p class="muted small">Part des joueurs de la période qui ont atteint chaque étape (leur meilleure partie).</p><div class="rowsbar">${funnel}</div></section>
        <section class="card w6"><h2 class="card-t">Heures de jeu</h2><p class="muted small">Sessions commencées à chaque heure.</p>${hoursHtml}</section>
        <section class="card w6"><h2 class="card-t">Révisions</h2><p class="muted small">Bonnes réponses de tous les joueurs de la période, depuis le début de leur partie.</p><div class="rowsbar">${learn}</div></section>
        <section class="card w6"><h2 class="card-t">Appareils</h2><p class="muted small">Part des joueurs.</p><div class="rowsbar">${devices}</div></section>
      </div>
      <section class="card"><h2 class="card-t">Joueurs</h2><p class="muted small">Un numéro anonyme par appareil, tiré au hasard par le jeu.</p><div class="scroll">${playersHtml}</div></section>`;
  }
  const move = (e) => {
    const t = e.target.closest?.('[data-tip]');
    if (!t || !body.contains(t)) { tip.style.display = 'none'; return; }
    tip.textContent = t.dataset.tip; tip.style.display = 'block';
    tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px'; tip.style.top = (e.clientY + 16) + 'px';
  };
  addEventListener('pointermove', move);
  const tick = setInterval(() => { if (Object.keys(all).length) draw(); }, 10000);
  subscribe();
  return () => { stop?.(); clearInterval(tick); removeEventListener('pointermove', move); };
}

function cols(items, every = 1, values = false) {
  const max = Math.max(1, ...items.map((x) => x.v));
  const bars = items.map((x) => { const p = (x.v / max) * 100; return `<div class="c" data-tip="${esc(x.tip)}" style="--h:${p}%"><i style="height:${p}%"></i>${values && x.v ? `<em>${x.v}</em>` : ''}</div>`; }).join('');
  const axis = items.map((x, i) => `<span>${i % every === 0 ? esc(x.lab) : ''}</span>`).join('');
  return `<div class="cols">${bars}</div><div class="axis">${axis}</div>`;
}
const bar = (label, p, v, t) => `<div class="rb" data-tip="${esc(t)}"><span>${label}</span><span class="track"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span><span class="v">${v}</span></div>`;
const table = (headers, rows, num = []) => `<table><thead><tr>${headers.map((x, i) => `<th class="${num.includes(i) ? 'n' : ''}">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${num.includes(i) ? 'n' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
