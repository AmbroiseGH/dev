/* Teste le calcul des points d'activité (src/activite.js). */
import { calculer, PTS, bonusTemps } from '../src/activite.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗ ' + m); } };
const now = Date.parse('2026-12-17T12:00:00'), J = 864e5, vieux = now - 30 * J;
const d = {
  owner: 'A',
  taches: { t1: { priorite: 'haute', echeance: '2026-12-10' }, t2: {} },
  rendus: {
    t1: { r1: { par: 'M', type: 'envoi', t: vieux, duree: 90 }, r2: { par: 'A', type: 'avis', pour: 'M', ok: false, t: vieux + 1 }, r3: { par: 'M', type: 'envoi', t: vieux + 2, duree: 60 }, r4: { par: 'A', type: 'avis', pour: 'M', ok: true, t: vieux + 3 } },
    t2: Object.fromEntries([1, 2, 3, 4, 5].map((i) => ['e' + i, { par: 'L', type: 'envoi', t: now - J + i }]))
  },
  idees: { i1: { coms: Object.fromEntries(Array.from({ length: 12 }, (_, k) => ['k' + k, { par: 'L', texte: 'x', t: now - J + k }])), par: 'M', t: vieux, statut: 'retenu', votes: { L: true, M: true, A: true }, flous: { L: true } }, i2: { par: 'L', t: now - J, statut: 'nouveau' } },
  chat: Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['c' + i, { par: 'M', t: now - 2 * J + i }]).concat([['x', { par: 'A', t: now }]]))
};
const A = calculer(d, now);
ok(!A.A, 'l’administrateur n’a pas de points');
const M = A.M;
ok(M.n.rendu === 2 && M.n.valide === 1 && M.n.prio === 1 && M.n.heure === 1, 'Marvin : 2 rendus, 1 validation prioritaire et à l’heure');
ok(M.n.idee === 1 && M.n.retenue === 1 && !M.n.soutien, 'Marvin : idée retenue, pas de point pour son propre pouce');
ok(M.n.message === 20, 'messages : 20 par jour au plus');
ok(M.n.temps === Math.round(PTS.valide * 150 / 240), 'bonus temps : 2 h 30 sur 4 h du montant de la validation');
ok(M.pts === 2 * PTS.rendu + PTS.valide + PTS.prio + PTS.heure + PTS.idee + PTS.retenue + 20 * PTS.message + M.n.temps, 'total de Marvin');
ok(bonusTemps(600) === PTS.valide && bonusTemps(0) === 0 && bonusTemps(5) >= 0, 'bonus temps plafonné à 100 % de la validation');
ok(M.sem === 20 * PTS.message, 'cette semaine : seulement les messages récents');
ok(A.L.n.rendu === 3 && A.L.n.soutien === 2 && A.L.n.idee === 1, 'Léa : 3 envois comptés au plus, pouce + « ? »');
ok(A.L.n.com === 10, 'commentaires : 10 par jour au plus');
ok(A.L.sem === 3 * PTS.rendu + PTS.idee + 10 * PTS.com, 'Léa cette semaine');
ok(Object.keys(calculer({}, now)).length === 0, 'base vide');
console.log(fail ? 'ÉCHEC' : 'OK'); process.exit(fail ? 1 : 0);
