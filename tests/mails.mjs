/* Teste la logique du script des mails (outils/mails-taches.gs) : attente de 5 minutes relancée à chaque ajout, un mail par personne. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = {}; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../outils/mails-taches.gs', import.meta.url), 'utf8'), ctx);
const { aEnvoyer } = ctx, MIN = 60000, W = 5 * MIN;
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗ ' + m); } };
const base = (taches) => ({ owner: 'A', membres: { A: { nom: 'Admin' }, L: { nom: 'Léa Martin' }, T: { nom: 'Tom Petit' }, X: { nom: 'Sans Mail' } },
  demandes: { L: { email: 'lea@x.fr' }, T: { email: 'tom@x.fr' }, X: {} }, jeux: { coc: { nom: 'Clash of Cab’s' } }, taches });
const t0 = 1_000_000_000;
const T = { a: { titre: 'Tâche 1', pour: { L: true }, t: t0 }, b: { titre: 'Tâche <2>', pour: { L: true, T: true, A: true }, t: t0 + 3 * MIN, echeance: '2026-12-22', priorite: 'haute', jeu: 'coc' } };
let p = aEnvoyer(base(T), t0 + 7 * MIN, 0, W); ok(p.mails.length === 0 && p.attendre, 'attend 5 min après le dernier ajout');
p = aEnvoyer(base(T), t0 + 8 * MIN, 0, W);
ok(p.mails.length === 2, 'un mail par personne (pas l’admin)');
const lea = p.mails.find((m) => m.uid === 'L'); ok(lea && lea.taches.length === 2 && /2 nouvelles tâches/.test(lea.sujet), 'Léa reçoit un seul mail avec ses 2 tâches');
ok(lea.html.includes('Tâche &lt;2&gt;') && !lea.html.includes('<2>'), 'titres échappés');
ok(lea.texte.includes('22 décembre') && lea.texte.includes('#/taches/b'), 'date et lien');
const tom = p.mails.find((m) => m.uid === 'T'); ok(tom && /Nouvelle tâche : Tâche <2>/.test(tom.sujet), 'Tom : une tâche');
T.a.notif = { L: true }; T.b.notif = { L: true, T: true };
p = aEnvoyer(base(T), t0 + 20 * MIN, 0, W); ok(p.mails.length === 0 && !p.attendre, 'personne n’est prévenu deux fois');
T.c = { titre: 'Sans mail', pour: { X: true }, t: t0 + 30 * MIN }; p = aEnvoyer(base(T), t0 + 40 * MIN, 0, W); ok(p.sansMail.length === 1 && p.mails.length === 0, 'compte sans e-mail marqué sans mail');
T.d = { titre: 'Ancienne', pour: { T: true }, t: t0 }; p = aEnvoyer(base(T), t0 + 40 * MIN, t0 + MIN, W); ok(!p.mails.some((m) => m.taches.some((x) => x.id === 'd')), 'tâches d’avant l’installation ignorées');
T.e = { titre: 'Finie', pour: { T: true }, t: t0 + 30 * MIN, fini: true }; p = aEnvoyer(base(T), t0 + 40 * MIN, 0, W); ok(!p.mails.some((m) => m.taches.some((x) => x.id === 'e')), 'tâche terminée ignorée');
console.log(fail ? 'ÉCHEC' : 'OK'); process.exit(fail ? 1 : 0);
