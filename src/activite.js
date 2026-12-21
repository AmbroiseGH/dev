/* Avancée de l'équipe, semaine par semaine (idée de Marvin : pas de classement ni de pourcentages).
   Tirée de ce que l'appli garde déjà (rendus et leur temps passé, temps de préparation des tâches, commentaires des idées et des rendus, validations, idées, commentaires, messages,
   mises à jour sorties), donc tout l'historique compte. Fonction pure, testée par tests/activite.mjs.
   L'administrateur la calcule (lui seul peut lire tous les rendus et tout le chat) et la range dans dev/activite. */
export const NB_SEMAINES = 8;
export const fmtDuree = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`);
const pad = (n) => String(n).padStart(2, '0');
/* Clé d'une semaine : date (locale) de son lundi, « 2026-12-14 ». */
export function lundi(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const semainePrec = (cle, n = 1) => { const [y, m, d] = cle.split('-').map(Number); return lundi(new Date(y, m - 1, d - 7 * n, 12).getTime()); };
const vide = () => ({ temps: 0, rendus: 0, valides: 0, idees: 0, coms: 0, messages: 0 });

export function calculerSemaines({ rendus = {}, idees = {}, chat = {}, majs = {}, taches = {}, comsRendus = {} } = {}, now = Date.now(), n = NB_SEMAINES) {
  const garde = new Set(Array.from({ length: n }, (_, i) => semainePrec(lundi(now), i)));
  const W = {};
  const sem = (t) => { const k = lundi(t); if (!garde.has(k)) return null; return (W[k] ||= { e: { ...vide(), majs: 0 }, p: {} }); };
  const add = (t, uid, champ, v = 1) => {
    const w = t && sem(t); if (!w) return;
    w.e[champ] += v;
    if (uid) { const p = (w.p[uid] ||= vide()); p[champ] += v; }
  };
  for (const R of Object.values(rendus || {})) for (const r of Object.values(R || {})) {
    if (!r?.t) continue;
    if (r.type === 'envoi') { add(r.t, r.par, 'rendus'); if (typeof r.duree === 'number' && r.duree > 0) add(r.t, r.par, 'temps', r.duree); }
    else if (r.type === 'avis' && r.ok && r.pour) add(r.t, r.pour, 'valides');
  }
  /* temps passé à préparer une tâche : compté pour son auteur, la semaine où il l'a créée */
  for (const t of Object.values(taches || {})) if (t?.par && typeof t.dureeCreation === 'number' && t.dureeCreation > 0) add(t.t, t.par, 'temps', t.dureeCreation);
  for (const i of Object.values(idees || {})) {
    if (!i) continue;
    add(i.t, i.par, 'idees');
    for (const c of Object.values(i.coms || {})) if (c?.par) add(c.t, c.par, 'coms');
  }
  /* commentaires sous les rendus : dev/comsRendus/<tâche>/<rendu>/<id> */
  for (const T of Object.values(comsRendus || {})) for (const R of Object.values(T || {})) for (const c of Object.values(R || {})) if (c?.par) add(c.t, c.par, 'coms');
  for (const m of Object.values(chat || {})) if (m?.par) add(m.t, m.par, 'messages');
  for (const m of Object.values(majs || {})) if (m?.sortie && m.sortieLe) { const w = sem(m.sortieLe); if (w) w.e.majs += 1; }
  return W;
}
