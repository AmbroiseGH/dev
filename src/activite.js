/* Points d'activité : calculés à partir de ce que l'appli garde déjà (rendus, validations, idées, soutiens, messages),
   donc tout l'historique compte, depuis le début. Fonction pure : testée par tests/activite.mjs.
   L'administrateur les calcule (lui seul peut lire tous les rendus) et les range dans dev/activite pour toute l'équipe. */
export const BAREME = [
  ['valide', 30, 'Tâche validée par l’administrateur', 'Tâches validées'],
  ['prio', 15, 'Bonus si la tâche était prioritaire', 'Bonus prioritaire'],
  ['heure', 10, 'Bonus si le travail est rendu avant l’échéance', 'Bonus à l’heure'],
  ['rendu', 10, 'Travail rendu sur une tâche (3 envois comptés au plus par tâche)', 'Travaux rendus'],
  ['temps', 1, 'Bonus temps passé, sur une tâche validée : jusqu’à +30 (autant qu’une tâche validée) pour 4 h de travail ou plus', 'Bonus temps passé'],
  ['retenue', 10, 'Idée ou bug retenu par l’administrateur', 'Idées retenues'],
  ['idee', 5, 'Idée proposée ou bug signalé', 'Idées et bugs'],
  ['com', 2, 'Commentaire sur une idée (10 par jour au plus)', 'Commentaires'],
  ['soutien', 1, 'Soutien (pouce) ou « ? » sur l’idée de quelqu’un d’autre', 'Soutiens et « ? »'],
  ['message', 1, 'Message dans le chat (20 par jour au plus)', 'Messages']
];
export const PTS = Object.fromEntries(BAREME.map(([k, p]) => [k, p]));
export const SEMAINE = 7 * 864e5;
/* Temps passé sur un rendu (jauge du formulaire), en minutes. */
export const DUREES = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];
export const TEMPS_MAX = 240; // à partir de 4 h, le bonus est au maximum
export const fmtDuree = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`);
/* Bonus d'une tâche validée selon le temps total déclaré sur ses envois : proportionnel, plafonné au montant de la validation. */
export const bonusTemps = (minutes) => Math.round(PTS.valide * Math.min(1, Math.max(0, minutes) / TEMPS_MAX));
const RETENUE = ['retenu', 'en_cours', 'fait'];
const finJour = (s) => { const d = new Date(String(s) + 'T23:59:59'); return isNaN(d) ? 0 : d.getTime(); };
const jour = (t) => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };

export function calculer({ taches = {}, rendus = {}, idees = {}, chat = {}, owner = '' } = {}, now = Date.now()) {
  const A = {};
  const add = (uid, k, t, fois = 1) => {
    if (!uid || uid === owner) return;
    const a = (A[uid] ||= { pts: 0, sem: 0, n: {} });
    const p = PTS[k] * fois;
    a.pts += p; a.n[k] = (a.n[k] || 0) + fois;
    if (t && now - t < SEMAINE) a.sem += p;
  };
  for (const [tid, R] of Object.entries(rendus || {})) {
    const T = taches?.[tid] || {};
    const L = Object.values(R || {}).filter((r) => r && r.t).sort((a, b) => a.t - b.t);
    const envois = {}, faits = new Set();
    for (const r of L) {
      if (r.type === 'envoi') {
        (envois[r.par] ||= []).push(r.t);
        if (envois[r.par].length <= 3) add(r.par, 'rendu', r.t);
      } else if (r.type === 'avis' && r.ok && r.pour && !faits.has(r.pour)) {
        faits.add(r.pour);
        add(r.pour, 'valide', r.t);
        if (T.priorite === 'haute') add(r.pour, 'prio', r.t);
        const minutes = L.filter((x) => x.type === 'envoi' && x.par === r.pour && x.t <= r.t && typeof x.duree === 'number').reduce((a, x) => a + x.duree, 0);
        const b = bonusTemps(minutes); if (b) add(r.pour, 'temps', r.t, b);
        const dernier = (envois[r.pour] || []).filter((x) => x <= r.t).pop();
        if (T.echeance && dernier && dernier <= finJour(T.echeance)) add(r.pour, 'heure', r.t);
      }
    }
  }
  const coms = [];
  for (const i of Object.values(idees || {})) {
    if (!i) continue;
    add(i.par, 'idee', i.t);
    if (RETENUE.includes(i.statut)) add(i.par, 'retenue', i.t);
    for (const u of Object.keys(i.votes || {})) if (u !== i.par) add(u, 'soutien', 0);
    for (const u of Object.keys(i.flous || {})) if (u !== i.par) add(u, 'soutien', 0);
    for (const c of Object.values(i.coms || {})) if (c?.par && c.t) coms.push(c);
  }
  const comJour = {};
  for (const c of coms.sort((a, b) => a.t - b.t)) {
    const k = c.par + '|' + jour(c.t);
    comJour[k] = (comJour[k] || 0) + 1;
    if (comJour[k] <= 10) add(c.par, 'com', c.t);
  }
  const parJour = {};
  for (const m of Object.values(chat || {}).sort((a, b) => (a?.t || 0) - (b?.t || 0))) {
    if (!m?.par || !m.t) continue;
    const k = m.par + '|' + jour(m.t);
    parJour[k] = (parJour[k] || 0) + 1;
    if (parJour[k] <= 20) add(m.par, 'message', m.t);
  }
  return A;
}
