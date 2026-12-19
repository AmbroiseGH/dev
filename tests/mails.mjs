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
/* mails des mises à jour (nouveautes.json) */
const { majAEnvoyer } = ctx;
const N = JSON.parse(readFileSync(new URL('../nouveautes.json', import.meta.url), 'utf8'));
ok(Array.isArray(N) && N.every((x) => typeof x.n === 'number' && x.titre && x.date && Array.isArray(x.points)), 'nouveautes.json bien formé');
ok(new Set(N.map((x) => x.n)).size === N.length, 'numéros de nouveautés uniques');
const L = [{ n: 1, titre: 'Un', points: ['a'] }, { n: 2, titre: 'Deux <b>', points: ['b'], lien: '#/idees' }];
let m = majAEnvoyer(L, null, base({}));
ok(m && m.n === 2 && m.neuves.length === 1 && m.mails.length === 2, 'première fois : seulement la dernière, à tous sauf l’admin et les sans e-mail');
ok(m.mails[0].html.includes('Deux &lt;b&gt;') && m.mails[0].texte.includes('#/idees') && /Nouveauté : Deux/.test(m.mails[0].sujet), 'contenu du mail de mise à jour');
ok(majAEnvoyer(L, 2, base({})) === null, 'déjà annoncée : rien');
m = majAEnvoyer([...L, { n: 3, titre: 'Trois', points: [] }], 1, base({})); ok(m.n === 3 && m.neuves.length === 2 && /2 nouveautés/.test(m.mails[0].sujet) && m.neuves[0].n === 3, 'plusieurs nouveautés dans un seul mail, la plus récente en premier');
/* abonnés hors appli (propriété ABONNES) */
const { abonnes_ } = ctx;
const ab = abonnes_('Mathis Bechon <mathis@exemple.fr>, autre@exemple.fr; pas une adresse');
ok(ab.length === 2 && ab[0].nom === 'Mathis Bechon' && ab[0].email === 'mathis@exemple.fr' && ab[1].email === 'autre@exemple.fr', 'liste ABONNES lue');
m = majAEnvoyer(L, null, base({}), ab);
ok(m.mails.length === 4 && m.mails.some((x) => x.email === 'mathis@exemple.fr' && x.texte.startsWith('Bonjour Mathis,')), 'les abonnés reçoivent la nouveauté');
const dejaMembre = m.mails.find((x) => x.uid)?.email;
ok(majAEnvoyer(L, null, base({}), [{ nom: 'X', email: dejaMembre.toUpperCase() }]).mails.length === 2, 'un abonné déjà membre ne reçoit pas deux fois');
console.log(fail ? 'ÉCHEC' : 'OK'); process.exit(fail ? 1 : 0);
