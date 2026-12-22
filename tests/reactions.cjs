/* Réactions emoji (chat, rendus, commentaires des rendus et des idées) dans un navigateur, sur les émulateurs Firebase :
   d'abord avec les anciennes règles (« mode attente »), puis avec les nouvelles, collées pendant que l'appli est ouverte.
   Mêmes prérequis que e2e.cjs, sans les fausses données. Usage : node tests/reactions.cjs [dossier des captures] */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:8090/?emu', DB = 'http://127.0.0.1:9000', AUTH = 'http://127.0.0.1:9099', NS = 'ifmkgames-default-rtdb';
const OUT = process.argv[2] || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
let step = '';
const log = (s) => { step = s; console.log('· ' + s); };
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const base = async (method, p, body) => (await fetch(`${DB}/${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) })).json();
const regles = async (R) => { const r = await fetch(`${DB}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(R) }); ok(r.ok, 'règles refusées : ' + await r.text()); };
const compte = async (email) => (await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }) })).json()).localId;
const jusqua = async (msg, f) => { for (let i = 0; i < 50; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(msg); };

/* les règles d'avant les réactions : les nouvelles, sans ce qu'elles ajoutent */
const NEUVES = JSON.parse(fs.readFileSync(path.join(__dirname, '../regles-firebase.json')));
const ANCIENNES = JSON.parse(JSON.stringify(NEUVES).replaceAll('feu|bravo|ok|hmm|vu', 'feu'));
{ const d = ANCIENNES.rules.dev; delete d.regles; delete d.reacRendus; delete d.comsRendus.$tid.$rid.$cid.reac; delete d.idees.$iid.coms.$cid.reac; }

(async () => {
  await fetch(`${AUTH}/emulator/v1/projects/demo-ifmkgames/accounts`, { method: 'DELETE' });
  await base('PUT', '', null);
  await regles(ANCIENNES);
  const a = await compte('admin@test.fr'), b = await compte('lea@test.fr'), perm = { stats: true, retours: true, idees: true, chat: true }, t = Date.now() - 36e5;
  await base('PUT', 'dev', {
    owner: a, membres: { [a]: { nom: 'Ambroise Bayot', role: 'admin', perm, t }, [b]: { nom: 'Léa Martin', role: 'collab', perm, t } },
    jeux: { coc: { nom: 'Clash of Cab’s', couleur: '#f07a2a', ordre: 1 } },
    taches: { t1: { titre: 'Dessiner Pascale', texte: 'Un portrait.', jeu: 'coc', pour: { [b]: true }, par: a, t, suivi: { [b]: { etat: 'rendu', t } } } },
    rendus: { t1: { r1: { par: b, type: 'envoi', t, texte: 'Voilà le portrait de Pascale.' }, r2: { par: b, type: 'envoi', t: t + 1000, texte: 'Et une variante.' }, r3: { par: a, type: 'avis', pour: b, ok: false, texte: 'Presque !', t: t + 2000 } } },
    comsRendus: { t1: { r1: { k1: { par: a, texte: 'Super début !', t: t + 3000 } } } },
    idees: { i1: { type: 'idee', titre: 'Mode nuit', texte: 'Des urgences la nuit.', par: b, t, statut: 'nouveau', coms: { k1: { par: a, texte: 'J’aime bien.', t: t + 1000 } } } },
    chat: { m1: { par: a, texte: 'Bonjour l’équipe', t }, m2: { par: b, texte: 'Coucou !', t: t + 1000 } }
  });

  const errors = [], browser = await chromium.launch();
  const ouvrir = async (opts, email, qui) => {
    const p = await (await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris', ...opts })).newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(`${qui} : ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404/.test(m.text()) && !/apis\.google\.com/.test(m.location()?.url || '')) errors.push(`${qui} console : ${m.text()}`); });
    await p.goto(BASE);
    await p.getByLabel('Adresse e-mail').fill(email); await p.getByLabel('Mot de passe').fill('secret123');
    await p.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await p.waitForSelector('.hello h1');
    return p;
  };
  const [A, B] = await Promise.all([ouvrir({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }, 'admin@test.fr', 'admin'), ouvrir({ ...devices['iPhone 13'], colorScheme: 'dark' }, 'lea@test.fr', 'léa')]);
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
  const aller = (p, h) => p.goto(BASE + h);
  const choisir = async (zone, nom) => { await zone.locator('.cadd').click(); await zone.getByRole('menuitem', { name: nom, exact: true }).click(); };
  const dansEcran = async (p, quoi) => {
    const r = await p.locator('.cpick').evaluate((x) => { const q = x.getBoundingClientRect(), c = x.closest('.modal-body, .chat-list')?.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, w: document.documentElement.clientWidth, ct: c ? c.top : 0, cb: c ? c.bottom : innerHeight }; });
    ok(r.l >= 0 && r.r <= r.w && r.t >= r.ct - 1 && r.b <= r.cb + 1, `${quoi} : la bulle dépasse ${JSON.stringify(r)}`);
  };
  /* un vrai doigt posé 700 ms */
  const appuiLong = async (p, cible) => {
    await cible.scrollIntoViewIfNeeded(); const q = await cible.boundingBox(), c = await p.context().newCDPSession(p);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x + q.width / 2, y: q.y + q.height / 2 }] });
    await p.waitForTimeout(700);
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  try {
    log('anciennes règles : rien de nouveau, le chat garde ses six réactions');
    await Promise.all([aller(A, '#/taches/t1'), aller(B, '#/chat')]);
    await A.locator('.rcoms .com').waitFor(); await A.waitForTimeout(500);
    ok(!(await A.locator('.creacts').count()), 'réactions visibles sur une tâche avec les anciennes règles');
    await aller(A, '#/idees'); await A.getByText('Mode nuit').click(); await A.locator('.modal .com').waitFor();
    ok(!(await A.locator('.modal .creacts').count()), 'réactions visibles sur une idée avec les anciennes règles');
    await A.keyboard.press('Escape');
    const mB = B.locator('.cmsg:not(.mine)').first();
    await mB.locator('.cadd').click();
    ok(await B.locator('.cpick button').count() === 6, 'le chat doit garder six réactions avec les anciennes règles');
    await dansEcran(B, 'chat, six réactions');
    await B.getByRole('menuitem', { name: 'Feu' }).click();
    await jusqua('réaction du chat pas enregistrée (anciennes règles)', async () => (await base('GET', `dev/chat/m1/reac/${b}`)) === 'feu');

    log('nouvelles règles collées : tout apparaît sans recharger');
    await aller(A, '#/taches/t1'); await A.locator('.rcoms .com').waitFor();
    const r1 = A.locator('.msg.envoi').first(), ecrit = r1.locator('.rcoms textarea');
    await ecrit.fill('Texte en cours');
    await regles(NEUVES);
    for (const p of [A, B]) await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await r1.locator('> .creacts .cadd').waitFor();
    ok(await A.locator('.msg.envoi > .creacts').count() === 2 && await A.locator('.msg.avis .creacts').count() === 0, 'une réaction par rendu, aucune sur les avis');
    ok(await r1.locator('.com .creacts').count() === 1, 'pas de réaction sur le commentaire du rendu');

    log('rendu : réagir, voir, changer, retirer');
    await aller(B, '#/taches/t1');
    const rB = B.locator('.msg.envoi').first(), zB = rB.locator('> .creacts'), zA = r1.locator('> .creacts');
    await zB.locator('.cadd').click();
    ok(await B.locator('.cpick button').count() === 10, 'dix réactions attendues');
    await dansEcran(B, 'rendu (téléphone)'); await shot(B, 'r1-choix-telephone');
    await B.locator('.taskhead h1').click(); ok(!(await B.locator('.cpick').count()), 'la bulle ne se ferme pas en touchant ailleurs');
    await choisir(zB, 'Bravo'); await zB.locator('.creac.on', { hasText: '👏' }).waitFor();
    const puce = zA.locator('.creac', { hasText: '👏' });
    await puce.waitFor(); ok(await puce.getAttribute('title') === 'Léa', 'survol : le prénom manque');
    await puce.click(); await zA.locator('.creac.on b', { hasText: '2' }).waitFor();
    await zA.locator('.cadd').click(); await dansEcran(A, 'rendu (ordinateur)'); await shot(A, 'r2-choix-ordinateur');
    await A.getByRole('menuitem', { name: 'C’est bon' }).click(); await zA.locator('.creac.on', { hasText: '✅' }).waitFor();
    ok(await zA.locator('.creac').count() === 2, 'changer de réaction doit remplacer la première');
    ok(await ecrit.inputValue() === 'Texte en cours', 'réagir efface le commentaire en cours d’écriture');

    log('appui long : on voit qui a réagi, sans rien changer');
    await zB.locator('.creac', { hasText: '✅' }).waitFor();
    await appuiLong(B, zB.locator('.creac', { hasText: '✅' }));
    await B.locator('.cqui', { hasText: 'Ambroise' }).waitFor({ timeout: 3000 });
    await dansEcran(B, 'qui a réagi'); await shot(B, 'r3-appui-long');
    await B.waitForTimeout(300);
    ok((await base('GET', `dev/reacRendus/t1/r1/${b}`)) === 'bravo', 'un appui long a changé la réaction');
    await B.locator('.taskhead h1').click(); ok(!(await B.locator('.cqui').count()), 'la bulle des noms reste ouverte');
    await zB.locator('.creac.on').tap(); await jusqua('toucher la même ne retire pas la réaction', async () => (await base('GET', `dev/reacRendus/t1/r1/${b}`)) === null);

    log('commentaire sous un rendu, commentaire d’une idée, chat');
    await choisir(rB.locator('.com .creacts'), 'À réfléchir'); await r1.locator('.com .creac', { hasText: '🤔' }).waitFor();
    ok(await ecrit.inputValue() === 'Texte en cours', 'réagir à un commentaire efface celui en cours d’écriture');
    await shot(A, 'r4-tache-ordinateur');
    await Promise.all([A, B].map(async (p) => { await aller(p, '#/idees'); await p.getByText('Mode nuit').click(); await p.locator('.modal .com .cadd').waitFor(); }));
    await A.locator('.modal .com-new textarea').fill('Idée en cours');
    await B.locator('.modal .com .cadd').click(); await dansEcran(B, 'idée (téléphone)'); await shot(B, 'r5-idee-telephone');
    await B.getByRole('menuitem', { name: 'Vu', exact: true }).click(); await A.locator('.modal .creac', { hasText: '👀' }).waitFor();
    ok(await A.locator('.modal .com-new textarea').inputValue() === 'Idée en cours', 'réagir efface le commentaire d’idée en cours d’écriture');
    await shot(A, 'r6-idee-ordinateur');
    await Promise.all([A, B].map((p) => p.keyboard.press('Escape')));
    await Promise.all([aller(A, '#/chat'), aller(B, '#/chat')]);
    const m2 = A.locator('.cmsg:not(.mine)').first(); await m2.hover(); await choisir(m2, 'Bravo');
    await B.locator('.cmsg.mine .creac', { hasText: '👏' }).waitFor();
    await B.locator('.cmsg.mine .cadd').click(); ok(await B.locator('.cpick button').count() === 10, 'dix réactions attendues dans le chat');
    await dansEcran(B, 'chat (téléphone, mon message)'); await shot(B, 'r7-chat-telephone');
    await B.locator('.chat-compose textarea').click();
    await B.locator('.cmsg:not(.mine) .cadd').first().click(); await dansEcran(B, 'chat (téléphone, premier message)'); await shot(B, 'r8-chat-telephone-haut');

    log('rendu supprimé : ses réactions partent avec lui');
    await base('PUT', `dev/reacRendus/t1/r2/${a}`, 'up');
    await aller(B, '#/taches/t1'); const r2 = B.locator('.msg.envoi').nth(1); await r2.locator('.creac', { hasText: '👍' }).waitFor();
    await r2.getByRole('button', { name: 'Supprimer ce rendu' }).click(); await B.locator('.modal').getByRole('button', { name: 'Supprimer' }).click();
    await jusqua('réactions encore là après la suppression du rendu', async () => (await base('GET', 'dev/reacRendus/t1/r2')) === null);
    ok(!errors.length, 'erreurs dans les pages :\n' + errors.join('\n'));
    console.log('OK');
  } catch (e) {
    console.error(`ÉCHEC (${step}) : ${e.message}`); if (errors.length) console.error(errors.join('\n'));
    await shot(A, 'r-echec-admin').catch(() => {}); await shot(B, 'r-echec-lea').catch(() => {});
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
