/* Teste l'avancée de la semaine (src/activite.js). */
import { calculerSemaines, cumulTemps, lundi, semainePrec, fmtDuree } from '../src/activite.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗ ' + m); } };
const now = new Date(2026, 11, 17, 12).getTime(), J = 864e5; // jeudi 17 décembre 2026
ok(lundi(now) === '2026-12-14' && lundi(new Date(2026, 11, 14, 0, 5).getTime()) === '2026-12-14' && lundi(new Date(2026, 11, 13, 23).getTime()) === '2026-12-07', 'semaines du lundi au dimanche');
ok(semainePrec('2026-12-14') === '2026-12-07' && semainePrec('2026-01-05') === '2025-12-29', 'semaine précédente');
ok(fmtDuree(205) === '3 h 25' && fmtDuree(45) === '45 min' && fmtDuree(120) === '2 h', 'durées');
const W = calculerSemaines({
  rendus: { t1: { a: { par: 'M', type: 'envoi', t: now - J, duree: 90 }, b: { par: 'A', type: 'avis', pour: 'M', ok: true, t: now }, c: { par: 'L', type: 'envoi', t: now - 7 * J, duree: 30 }, d: { par: 'L', type: 'envoi', t: now - 70 * J } } },
  idees: { i1: { par: 'L', t: now - 2 * J, coms: { k: { par: 'M', t: now } } } },
  chat: { c1: { par: 'M', t: now }, c2: { par: 'M', t: now - 8 * J } },
  majs: { m1: { sortie: true, sortieLe: now - J }, m2: { sortie: true }, m3: { sortieLe: now } }
}, now);
const s = W['2026-12-14'], p = W['2026-12-07'];
ok(s.e.temps === 90 && s.e.rendus === 1 && s.e.valides === 1 && s.e.idees === 1 && s.e.coms === 1 && s.e.messages === 1 && s.e.majs === 1, 'totaux de la semaine');
ok(s.p.M.temps === 90 && s.p.M.valides === 1 && s.p.M.coms === 1 && s.p.L.idees === 1, 'ce que chacun a fait');
ok(p.e.temps === 30 && p.e.rendus === 1 && p.e.messages === 1 && p.p.L.rendus === 1, 'semaine précédente');
ok(Object.keys(W).length === 2, 'seulement les 8 dernières semaines');
/* temps passé à préparer une tâche : pour son auteur, dans la semaine de sa création */
const T = calculerSemaines({
  rendus: { t1: { a: { par: 'M', type: 'envoi', t: now - J, duree: 90 } } },
  taches: { t1: { par: 'A', t: now - 2 * J, dureeCreation: 45 }, t2: { par: 'A', t: now - 7 * J, dureeCreation: 20 }, t3: { par: 'A', t: now }, t4: { par: 'A', t: now - 70 * J, dureeCreation: 60 }, t5: { t: now, dureeCreation: 10 } }
}, now);
ok(T['2026-12-14'].e.temps === 135 && T['2026-12-14'].p.A.temps === 45 && T['2026-12-14'].p.M.temps === 90 && T['2026-12-14'].e.rendus === 1, 'temps de préparation des tâches (semaine en cours)');
ok(T['2026-12-07'].e.temps === 20 && T['2026-12-07'].p.A.temps === 20 && T['2026-12-07'].e.rendus === 0, 'temps de préparation (semaine précédente, pas un rendu)');
ok(Object.keys(T).length === 2, 'tâches trop anciennes ignorées');
/* commentaires sous les rendus : comptés dans « commentaires », pour leur auteur, la semaine où ils sont écrits */
const C = calculerSemaines({
  idees: { i1: { par: 'L', t: now - 2 * J, coms: { k: { par: 'M', t: now } } } },
  comsRendus: { t1: { r1: { a: { par: 'A', t: now, texte: 'Bravo' }, b: { par: 'M', t: now - J, texte: 'Merci' } }, r2: { c: { par: 'A', t: now - 7 * J, texte: 'Plus grand ?' } } }, t2: { r3: { d: { par: 'L', t: now - 70 * J, texte: 'Ancien' } } } }
}, now);
ok(C['2026-12-14'].e.coms === 3 && C['2026-12-14'].p.A.coms === 1 && C['2026-12-14'].p.M.coms === 2, 'commentaires des rendus (semaine en cours, avec ceux des idées)');
ok(C['2026-12-07'].e.coms === 1 && C['2026-12-07'].p.A.coms === 1 && Object.keys(C).length === 2, 'commentaires des rendus (semaine précédente, trop anciens ignorés)');
/* temps de chacun par type (profil) : dans la semaine (parType) et cumulé depuis le début, même au-delà des 8 semaines */
const donnees = {
  rendus: { t1: { a: { par: 'M', type: 'envoi', t: now - J, duree: 90 }, b: { par: 'M', type: 'envoi', t: now - 70 * J, duree: 60 }, c: { par: 'A', type: 'avis', pour: 'M', ok: true, t: now }, d: { par: 'M', type: 'envoi', t: now } } },
  taches: { t1: { par: 'A', t: now - 2 * J, dureeCreation: 45 }, t2: { par: 'M', t: now - 100 * J, dureeCreation: 15 }, t3: { par: 'A', t: now } }
};
const P = calculerSemaines(donnees, now)['2026-12-14'];
ok(P.p.M.parType?.rendus === 90 && !P.p.M.parType.prepa && P.p.A.parType?.prepa === 45 && !P.p.A.parType.rendus, 'temps de la semaine par type');
ok(P.p.A.temps === 45 && P.p.M.temps === 90, 'le total de la semaine ne change pas');
const K = cumulTemps(donnees);
ok(K.M.rendus === 150 && K.M.prepa === 15 && K.A.prepa === 45 && !K.A.rendus && Object.keys(K).length === 2, 'temps cumulé depuis le début, par type');
ok(Object.keys(cumulTemps({})).length === 0, 'aucun temps : rien');
console.log(fail ? 'ÉCHEC' : 'OK'); process.exit(fail ? 1 : 0);
