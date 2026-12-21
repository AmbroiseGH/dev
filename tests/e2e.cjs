/* Parcours complet dans un navigateur, sur les émulateurs Firebase : l'administrateur et une collaboratrice.
   Prérequis (tests/README.md) : émulateurs lancés, appli servie sur http://127.0.0.1:8090, fausses données (tests/fake.py).
   Usage : node tests/e2e.cjs [dossier des captures] */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = 'http://127.0.0.1:8090/?emu';
const OUT = process.argv[2] || path.join(__dirname, 'out');
const DB = 'http://127.0.0.1:9000', NS = 'ifmkgames-default-rtdb';
fs.mkdirSync(OUT, { recursive: true });
const FILES = process.env.FILES || '/tmp/devwork';
let step = '';
const log = (s) => { step = s; console.log('· ' + s); };
const errors = [];
const watchErrors = (p, who) => {
  p.on('pageerror', (e) => errors.push(`${who} pageerror: ${e.message}`));
  /* apis.google.com (fenêtre de connexion Google, préchargée sur téléphone) n'est pas joignable depuis les tests */
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404/.test(m.text()) && !/apis\.google\.com/.test(m.location()?.url || '')) errors.push(`${who} console: ${m.text()}`); });
};
const noModal = (p) => p.waitForSelector('.modal-wrap', { state: 'detached', timeout: 15000 });
const PDFS = ['consignes-1-page.pdf', 'livret-35-pages.pdf', 'protege.pdf', 'abime.pdf']; // tests/pdf
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });

(async () => {
  /* base vierge */
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-ifmkgames/accounts', { method: 'DELETE' });
  await fetch(`${DB}/.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: 'null' });
  await fetch(`${DB}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(__dirname, '../regles-firebase.json')) });
  execFileSync('python3', [path.join(__dirname, 'fake.py')], { stdio: 'inherit' });

  const browser = await chromium.launch();
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctxA.addInitScript(() => { try { localStorage.setItem('coc-dash-key', 'owner'); } catch (e) {} });
  const ctxB = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const A = await ctxA.newPage(), B = await ctxB.newPage();
  watchErrors(A, 'admin'); watchErrors(B, 'léa');
  try {
    log('admin : création du compte');
    await A.goto(BASE);
    await A.getByRole('button', { name: 'Créer un compte' }).click();
    await A.getByLabel('Prénom et nom').fill('Ambroise Bayot');
    await A.getByLabel('Adresse e-mail').fill('admin@test.fr');
    await A.getByLabel('Mot de passe').fill('secret123');
    await shot(A, '01-connexion');
    await A.getByRole('button', { name: 'Créer mon compte' }).click();
    log('admin : première ouverture');
    await A.getByRole('button', { name: 'Je suis l’administrateur' }).click();
    await A.waitForSelector('.hello h1');
    await A.waitForSelector('.playcard');
    if (!(await A.innerText('.hello h1')).includes('Ambroise')) throw new Error('accueil sans prénom');
    await A.waitForTimeout(600);
    await shot(A, '02-accueil-admin');

    log('léa : demande d’accès (téléphone)');
    await B.goto(BASE);
    await B.getByRole('button', { name: 'Créer un compte' }).click();
    await B.getByLabel('Prénom et nom').fill('Léa Martin');
    await B.getByLabel('Adresse e-mail').fill('lea@test.fr');
    await B.getByLabel('Mot de passe').fill('secret123');
    await B.getByRole('button', { name: 'Créer mon compte' }).click();
    await B.getByText('Demande envoyée').waitFor();
    await shot(B, '03-attente-lea');

    log('admin : accepte Léa');
    await A.goto(BASE + '#/equipe');
    await A.getByText('Demandes en attente').waitFor();
    await shot(A, '04-equipe-demande');
    await A.getByRole('button', { name: 'Collaborateur' }).first().click();
    await B.waitForSelector('.tabbar', { timeout: 15000 });
    await B.waitForTimeout(800);
    await shot(B, '05-accueil-lea');

    log('admin : objectifs de la mise à jour de Noël');
    await A.goto(BASE + '#/objectifs');
    await A.getByRole('heading', { name: 'Mise à jour de Noël' }).waitFor();
    for (const o of ['Neige sur Mérignac et décorations de Noël', 'Trois nouveaux personnages tirés du trombinoscope', 'Un coffre de Noël dans la boutique']) {
      const inp = A.getByPlaceholder('Ajouter un objectif, puis Entrée');
      await inp.fill(o); await inp.press('Enter');
      await A.getByText(o).waitFor();
    }
    await A.locator('.obj .ob-st').first().click();
    await A.locator('.obj .ob-st').first().click();
    await A.waitForSelector('.obj.fait');
    await A.locator('.obj .ob-st').nth(1).click();
    await A.waitForSelector('.obj.en_cours');
    await shot(A, '06-objectifs');

    log('admin : nouvelle tâche pour Léa');
    await A.goto(BASE + '#/taches');
    await A.getByRole('button', { name: 'Nouvelle tâche' }).click();
    await A.getByLabel('Titre').fill('Dessiner Pascale en colère');
    await A.getByLabel('Consignes').fill('Un portrait de **Pascale Matué** en colère, pour la chambre disciplinaire.\n- PNG avec transparence\n- environ 815 × 1086');
    await A.locator('.modal .chips').first().getByRole('button', { name: 'Léa Martin' }).click();
    await A.locator('.modal').getByRole('button', { name: 'Image' }).click();
    await A.getByLabel('Échéance').fill('2026-12-22');
    await A.locator('.modal').getByRole('button', { name: 'Prioritaire' }).click();
    await A.locator('.modal input[type=file]').setInputFiles([path.join(FILES, 'notes.txt'), ...PDFS.map((f) => path.join(__dirname, 'pdf', f))]);
    if (await A.locator('.modal input[type=range]').count()) throw new Error('le curseur du temps est encore là');
    const corr = await A.$eval('.modal textarea', (t) => [t.spellcheck, t.lang, t.getAttribute('autocapitalize')].join());
    if (corr !== 'true,fr,sentences') throw new Error('correcteur d’orthographe absent des consignes : ' + corr);
    await A.locator('.modal').getByLabel('Minutes').fill('45');
    await shot(A, '07-nouvelle-tache');
    await A.locator('.modal .jauge-f').screenshot({ path: path.join(OUT, '07b-temps-preparation.png') });
    await A.getByRole('button', { name: 'Créer la tâche' }).click();
    await A.waitForSelector('.taskhead h1');
    await A.waitForSelector('.ftile');
    await A.locator('.creee .duree').getByText('45 min').waitFor();
    await A.getByRole('button', { name: 'Modifier', exact: true }).click();
    if ((await A.locator('.modal').getByLabel('Minutes').inputValue()) !== '45') throw new Error('le temps de préparation n’est pas repris à la modification');
    await A.locator('.modal').getByLabel('Heures').fill('1');
    await A.getByRole('button', { name: 'Enregistrer' }).click();
    await noModal(A);
    await A.locator('.creee .duree').getByText('1 h 45').waitFor();
    await shot(A, '07c-tache-temps-preparation');

    log('admin : aperçu des PDF');
    const tuile = (p, nom) => p.locator(`.ftile[title="${nom}"]`);
    for (const f of ['consignes-1-page.pdf', 'livret-35-pages.pdf']) await tuile(A, f).locator('.ft-vis.pdf img').waitFor({ timeout: 20000 });
    /* un PDF envoyé avant ce changement n'a pas de miniature : elle est dessinée quand la vignette s'affiche */
    const tid = A.url().split('#/taches/')[1];
    const pjT = await (await fetch(`${DB}/dev/taches/${tid}/pj.json?ns=${NS}`, { headers: { Authorization: 'Bearer owner' } })).json();
    const idLivret = Object.keys(pjT).find((k) => pjT[k].nom === 'livret-35-pages.pdf');
    await fetch(`${DB}/dev/pj/${idLivret}/m/mini.json?ns=${NS}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
    await A.reload(); await A.waitForSelector('.taskhead h1');
    await tuile(A, 'livret-35-pages.pdf').locator('.ft-vis.pdf img').waitFor({ timeout: 20000 });
    await tuile(A, 'livret-35-pages.pdf').locator('.ft-open').click();
    await A.locator('.pdf-page canvas').first().waitFor({ timeout: 20000 });
    if ((await A.innerText('.pdf-num')) !== 'Page 1 / 35') throw new Error('numéro de page du PDF : ' + (await A.innerText('.pdf-num')));
    const dessinees = await A.locator('.pdf-page canvas').count();
    if (dessinees < 1 || dessinees > 8) throw new Error(`les pages du PDF ne se dessinent pas au fur et à mesure (${dessinees} sur 35)`);
    await A.waitForTimeout(300);
    await shot(A, '07d-pdf-ordinateur');
    await A.getByRole('button', { name: 'Agrandir' }).click();
    if ((await A.innerText('.pdf-zv')) !== '125 %') throw new Error('zoom du PDF');
    await A.$eval('.modal-body', (b) => { b.scrollTop = b.scrollHeight; });
    await A.locator('.pdf-num', { hasText: 'Page 35 / 35' }).waitFor({ timeout: 10000 });
    await A.locator('.pdf-page').last().locator('canvas').waitFor({ timeout: 20000 });
    if (await A.locator('.pdf-page').first().locator('canvas').count()) throw new Error('la première page n’est pas effacée quand on est loin');
    await A.keyboard.press('Escape'); await noModal(A);
    await tuile(A, 'protege.pdf').locator('.ft-open').click();
    await A.locator('.pdf-err', { hasText: 'mot de passe' }).waitFor({ timeout: 20000 });
    if (!(await A.locator('.modal-foot').getByRole('button', { name: 'Télécharger' }).count())) throw new Error('pas de bouton Télécharger pour le PDF protégé');
    await A.waitForTimeout(400);
    await shot(A, '07e-pdf-protege');
    await A.keyboard.press('Escape'); await noModal(A);
    await tuile(A, 'abime.pdf').locator('.ft-open').click();
    await A.locator('.pdf-err', { hasText: 'abîmé' }).waitFor({ timeout: 20000 });
    await A.keyboard.press('Escape'); await noModal(A);

    log('léa : rend son travail');
    await B.goto(BASE + '#/taches');
    await B.getByText('Dessiner Pascale en colère').click();
    await B.getByRole('button', { name: 'Je m’y mets' }).click();
    await B.waitForTimeout(500);
    /* aperçu d'un PDF sur téléphone : à la largeur de l'écran, net (écran haute résolution) */
    await B.locator('.ftile[title="consignes-1-page.pdf"] .ft-open').click();
    await B.locator('.pdf-page canvas').first().waitFor({ timeout: 20000 });
    const net = await B.$eval('.pdf-page', (p) => ({ w: p.getBoundingClientRect().width, c: p.querySelector('canvas').width, dpr: devicePixelRatio, ecran: innerWidth }));
    if (net.w > net.ecran || net.w < net.ecran * 0.8) throw new Error('page du PDF pas à la largeur du téléphone : ' + JSON.stringify(net));
    if (net.c < net.w * net.dpr * 0.95) throw new Error('page du PDF floue sur téléphone : ' + JSON.stringify(net));
    await B.waitForTimeout(300);
    await shot(B, '07f-pdf-telephone');
    await B.locator('.modal-head').getByRole('button', { name: 'Fermer' }).click(); await noModal(B);
    await B.locator('.ftile[title="livret-35-pages.pdf"] .ft-open').click();
    await B.locator('.pdf-page canvas').first().waitFor({ timeout: 20000 });
    await B.getByRole('button', { name: 'Agrandir' }).click();
    await B.$eval('.modal-body', (b) => { b.scrollTop = b.scrollHeight * 0.5; });
    await B.locator('.pdf-num', { hasText: /Page 1[6-9] \/ 35/ }).waitFor({ timeout: 10000 });
    await B.waitForTimeout(800);
    if ((await B.locator('.pdf-page canvas').count()) > 8) throw new Error('trop de pages dessinées à la fois sur téléphone');
    await shot(B, '07g-pdf-telephone-35-pages');
    await B.locator('.modal-head').getByRole('button', { name: 'Fermer' }).click(); await noModal(B);
    await B.locator('#composer input[type=file]').setInputFiles(path.join(FILES, 'pascale.png'));
    await B.locator('#composer textarea').fill('Voici une première version, avec la transparence.');
    if (await B.locator('#composer input[type=range]').count()) throw new Error('le curseur du temps est encore là');
    if ((await B.$eval('#composer textarea', (t) => t.spellcheck && t.lang)) !== 'fr') throw new Error('correcteur d’orthographe absent du rendu');
    await B.locator('#composer').getByLabel('Minutes').fill('90'); await B.locator('#composer').getByLabel('Minutes').blur();
    if ((await B.locator('#composer').getByLabel('Heures').inputValue()) !== '1' || (await B.locator('#composer').getByLabel('Minutes').inputValue()) !== '30') throw new Error('90 min ne devient pas 1 h 30');
    await B.locator('#composer').getByLabel('Heures').fill('3'); await B.locator('#composer').getByLabel('Minutes').fill('25');
    await shot(B, '08-rendu-lea');
    await B.getByRole('button', { name: 'Envoyer mon travail' }).click();
    await B.waitForSelector('.msg.envoi .ftile', { timeout: 20000 });
    await B.getByText('3 h 25').first().waitFor();
    await B.waitForTimeout(500);
    if ((await B.$eval('#composer textarea', (t) => t.value)) !== '' || (await B.$$('#composer .picked-f')).length) throw new Error('le formulaire de rendu ne s’est pas vidé après l’envoi');
    await shot(B, '09-rendu-envoye-lea');

    log('léa : modifie son rendu, puis rend une fiche idée');
    await B.getByRole('button', { name: 'Modifier mon rendu' }).click();
    if (await B.$eval('.modal input[type=url]', (t) => t.hasAttribute('spellcheck'))) throw new Error('correcteur dans le champ du lien');
    await B.locator('.modal textarea').fill('Voici la version 2, avec la transparence et les ombres.');
    await B.locator('.modal').getByRole('button', { name: 'Enregistrer' }).click();
    await B.getByText('avec la transparence et les ombres').waitFor();
    await B.getByText(/modifié/).first().waitFor();
    await noModal(B);
    await B.getByRole('button', { name: 'Rendre une fiche idée' }).click();
    if ((await B.locator('.modal select').last().inputValue()) === '') throw new Error('la tâche n’est pas choisie dans la fiche idée');
    await B.getByLabel('Titre').fill('Pascale en pull de Noël');
    await B.getByLabel('Détails').fill('Une variante pour la mise à jour de Noël.');
    await B.locator('.modal').getByRole('button', { name: 'Envoyer' }).click();
    await B.waitForSelector('.idea-chip', { timeout: 15000 });
    await noModal(B);
    await shot(B, '09b-fiche-idee-rendue');

    log('commentaires sous le rendu : admin, puis léa (badge, réponse, repli, suppression)');
    await B.goto(BASE + '#/accueil'); await B.waitForSelector('.hello h1');
    const rA = A.locator('.msg.envoi').first(), btnA = rA.locator('.rc-btn');
    await btnA.filter({ hasText: 'Commentaires (0)' }).waitFor({ timeout: 15000 });
    if ((await rA.locator('.rcoms textarea').evaluate((t) => t.spellcheck && t.lang)) !== 'fr') throw new Error('correcteur d’orthographe absent des commentaires');
    await rA.locator('.rcoms textarea').fill('Super début ! Tu peux agrandir un peu le visage ?');
    await rA.getByRole('button', { name: 'Commenter' }).click();
    await btnA.filter({ hasText: 'Commentaires (1)' }).waitFor();
    /* Léa est prévenue par le badge de l'onglet Tâches et sur la carte de la tâche */
    await B.locator('#tabbar a[href="#/taches"] .badge', { hasText: '1' }).waitFor({ timeout: 15000 });
    await B.goto(BASE + '#/taches');
    await B.locator('.taskcard .tc-coms').first().waitFor();
    await shot(B, '09c-badge-commentaire-lea');
    await B.getByText('Dessiner Pascale en colère').click();
    const rB = B.locator('.msg.envoi').first();
    await rB.locator('.com-t', { hasText: 'agrandir un peu le visage' }).waitFor({ timeout: 15000 });
    await B.locator('#tabbar a[href="#/taches"] .badge').waitFor({ state: 'detached', timeout: 15000 });
    await rB.locator('.rcoms textarea').fill('Oui, je m’en occupe ce soir.');
    await rB.getByRole('button', { name: 'Commenter' }).click();
    await rB.locator('.rc-btn', { hasText: 'Commentaires (2)' }).waitFor();
    await btnA.filter({ hasText: 'Commentaires (2)' }).waitFor({ timeout: 15000 });
    await rA.locator('.rcoms textarea').fill('Merci !');
    await rA.getByRole('button', { name: 'Commenter' }).click();
    await btnA.filter({ hasText: 'Commentaires (3)' }).waitFor();
    await rB.locator('.rc-btn', { hasText: 'Commentaires (3)' }).waitFor({ timeout: 15000 });
    if (await rA.locator('.rc-in').isHidden() || await rB.locator('.rc-in').isHidden()) throw new Error('la liste des commentaires se replie toute seule');
    await B.waitForTimeout(400);
    await rA.scrollIntoViewIfNeeded(); await shot(A, '09d-commentaires-admin');
    await rB.locator('.rcoms').scrollIntoViewIfNeeded(); await shot(B, '09e-commentaires-lea');
    /* au-delà de 2 commentaires : repliée par défaut ; le choix de chacun est gardé sur l'appareil */
    await A.reload(); await A.waitForSelector('.taskhead h1');
    await A.locator('.msg.envoi').first().locator('.rc-btn', { hasText: 'Commentaires (3)' }).waitFor({ timeout: 15000 });
    if (!(await A.locator('.msg.envoi').first().locator('.rc-in').isHidden())) throw new Error('commentaires pas repliés au-delà de 2');
    await A.locator('.msg.envoi').first().locator('.rc-btn').click();
    if (await A.locator('.msg.envoi').first().locator('.rc-in').isHidden()) throw new Error('les commentaires ne se déplient pas');
    await A.reload(); await A.waitForSelector('.taskhead h1');
    await A.locator('.msg.envoi').first().locator('.rc-btn', { hasText: 'Commentaires (3)' }).waitFor({ timeout: 15000 });
    if (await A.locator('.msg.envoi').first().locator('.rc-in').isHidden()) throw new Error('le choix « déplié » n’est pas gardé');
    /* chacun supprime son commentaire */
    if (await rB.locator('.com', { hasText: 'Super début' }).getByRole('button', { name: 'Supprimer ce commentaire' }).count()) throw new Error('Léa peut supprimer le commentaire de l’administrateur');
    await rB.locator('.com', { hasText: 'je m’en occupe' }).getByRole('button', { name: 'Supprimer ce commentaire' }).click();
    await B.locator('.modal').getByRole('button', { name: 'Supprimer' }).click();
    await rB.locator('.rc-btn', { hasText: 'Commentaires (2)' }).waitFor({ timeout: 15000 });
    await noModal(B);

    log('admin : vérifie et valide');
    await A.waitForSelector('.msg.envoi .ftile', { timeout: 20000 });
    await A.locator('.msg.envoi .ft-open').first().click();
    await A.waitForSelector('.preview img', { timeout: 20000 });
    const ok = await A.$eval('.preview img', (i) => i.complete && i.naturalWidth === 815 && i.naturalHeight === 1086);
    if (!ok) throw new Error('aperçu de l’image rendue incorrect');
    await shot(A, '10-apercu-rendu');
    await A.keyboard.press('Escape');
    await A.waitForTimeout(300);
    await A.getByRole('button', { name: 'Valider' }).first().click();
    await A.locator('.modal textarea').fill('Parfait, merci Léa !');
    await A.locator('.modal').getByRole('button', { name: 'Valider' }).click();
    await A.waitForSelector('.msg.avis.ok');
    await A.getByText('Terminée').first().waitFor();
    await noModal(A);
    await shot(A, '11-tache-validee');

    log('léa : idée et bug avec capture');
    await B.goto(BASE + '#/idees');
    await B.getByRole('button', { name: 'Signaler un bug' }).click();
    await B.getByLabel('Titre').fill('Le coffre se ferme tout seul sur iPhone');
    await B.getByLabel('Détails').fill('1. Ouvrir le Kinédex\n2. Ouvrir un coffre\n3. Il se referme avant la fin');
    await B.locator('.modal input[type=file]').setInputFiles(path.join(FILES, 'capture.png'));
    await B.getByRole('button', { name: 'Envoyer' }).click();
    await B.getByText('Le coffre se ferme tout seul sur iPhone').waitFor({ timeout: 20000 });
    await B.getByRole('button', { name: 'Proposer une idée' }).click();
    await B.getByLabel('Titre').fill('Un mode « garde de nuit »');
    await B.getByLabel('Détails').fill('Des urgences la nuit, avec des patients différents.');
    await B.getByRole('button', { name: 'Envoyer' }).click();
    await B.getByText('Un mode « garde de nuit »').waitFor();
    await noModal(B);
    await shot(B, '12-idees-lea');

    log('léa : chat');
    await B.goto(BASE + '#/chat');
    if ((await B.$eval('.chat-compose textarea', (t) => t.spellcheck && t.lang)) !== 'fr') throw new Error('correcteur d’orthographe absent du chat');
    await B.locator('.chat-compose textarea').fill('Coucou l’équipe ! Le portrait de Pascale est rendu 🎨');
    await B.locator('.chat-compose .btn').click();
    await B.waitForSelector('.cmsg.mine');

    log('admin : chat et idées');
    await A.goto(BASE + '#/chat');
    await A.waitForSelector('.cmsg:not(.mine)');
    await A.locator('.chat-compose textarea').fill('Merci Léa, il est superbe. Prochaine étape : Mathieu en tenue de Noël.');
    await A.keyboard.press('Enter');
    await A.waitForSelector('.cmsg.mine');
    await B.waitForSelector('.cmsg:not(.mine)');
    await B.locator('.cmsg:not(.mine) .cadd').first().click();
    await B.getByRole('menuitem', { name: 'Feu' }).click();
    await B.waitForSelector('.creac.on');
    await A.waitForSelector('.cmsg.mine .creac');
    await shot(A, '13-chat-admin');
    await shot(B, '14-chat-lea');
    await A.goto(BASE + '#/idees');
    await A.getByText('Le coffre se ferme tout seul sur iPhone').click();
    await A.waitForSelector('.modal .ftile');
    await A.locator('.modal select').first().selectOption('retenu');
    await A.locator('.com-new textarea').fill('Tu l’as vu sur quel iPhone ?');
    await A.getByRole('button', { name: 'Commenter' }).click();
    await A.waitForSelector('.com');
    await A.locator('.admin-box textarea').fill('Merci, je regarde ça dans la Beta.');
    await A.getByRole('button', { name: 'Enregistrer' }).click();
    await noModal(A);
    await shot(A, '15-idees-admin');

    log('léa : lance un vote ; admin : vote, explique et clôt');
    await B.goto(BASE + '#/equipe');
    await B.getByRole('button', { name: 'Lancer un vote' }).click();
    await B.getByLabel('La question').fill('On met de la neige sur la carte pour Noël ?');
    await B.getByLabel('Détails').fill('Seulement en décembre, sur la carte de Mérignac.');
    await B.getByLabel('Réponse 3').fill('Seulement sur le cabinet');
    await B.locator('.modal').getByRole('button', { name: 'Lancer' }).click();
    await noModal(B);
    await B.waitForSelector('.vote');
    await B.locator('.vote-opt', { hasText: 'Pour' }).click();
    await B.waitForSelector('.vote-opt.on');
    await A.goto(BASE + '#/equipe');
    await A.waitForSelector('.vote .vote-opt');
    await A.locator('.vote-opt', { hasText: 'Seulement sur le cabinet' }).click();
    await A.waitForSelector('.vote-opt.on');
    await A.locator('.vote-mot textarea').fill('La carte entière risque d’être lourde sur les iPhone.');
    await A.locator('.vote-mot').getByRole('button', { name: 'Répondre' }).click();
    await A.waitForSelector('.vote-reps .com');
    await B.waitForSelector('.vote-reps .com');
    await shot(B, '15b-vote-lea');
    await A.getByRole('button', { name: 'Clore le vote' }).click();
    await B.waitForSelector('.votes-finis[open] .vote.clos');
    await A.waitForSelector('.votes-finis[open] .vote.clos .vote-opt.top');
    await shot(A, '15c-vote-clos-admin');

    log('statistiques et retours');
    await A.goto(BASE + '#/stats');
    await A.waitForSelector('.st .tile');
    await A.waitForTimeout(500);
    await shot(A, '16-stats');
    await A.goto(BASE + '#/retours');
    await A.waitForSelector('.fb');
    await shot(A, '17-retours');
    await A.getByRole('tab', { name: /Trombinoscope/ }).click();
    await A.waitForSelector('.tb-pic img', { timeout: 15000 });
    await A.waitForTimeout(500);
    await shot(A, '18-trombinoscope');
    await A.locator('.tb').first().click();
    await A.waitForSelector('.tb-ph img.full', { timeout: 15000 });
    await shot(A, '19-fiche-photo');
    await A.keyboard.press('Escape');
    await A.waitForSelector('.tb.gone');
    await A.getByRole('tab', { name: /Demandes/ }).click();
    await A.waitForSelector('.fb.ret');
    if ((await A.locator('.fb.ret').count()) !== 2) throw new Error('les 2 demandes sur les données ne sont pas affichées');
    await shot(A, '19b-demandes-donnees');

    log('jeux et accueil');
    log('léa : ajoute sa version du jeu (la fiche reste au créateur)');
    await B.goto(BASE + '#/jeux/coc');
    if (await B.getByRole('button', { name: 'Modifier', exact: true }).count()) throw new Error('Léa peut modifier la fiche du jeu');
    await B.getByRole('button', { name: 'Ajouter ma version' }).click();
    await B.getByLabel('Lien').fill('https://lea.github.io/clashofcabs/');
    await B.getByLabel('Description').fill('Avec la neige de Noël');
    await B.locator('.modal').getByRole('button', { name: 'Enregistrer' }).click();
    await noModal(B);
    await B.waitForSelector('.versions .version');
    await shot(B, '19c-version-lea');
    await A.goto(BASE + '#/jeux/coc');
    await A.waitForSelector('.gamehero');
    await shot(A, '20-fiche-jeu');
    await A.goto(BASE + '#/accueil');
    await A.waitForSelector('.dash .card');
    await A.waitForTimeout(500);
    // 3 h 25 rendues par Léa + 1 h 45 de préparation de la tâche par l'administrateur
    await A.locator('.wk-t').getByText('5 h 10').first().waitFor({ timeout: 10000 });
    await shot(A, '21-accueil-admin-fin');
    await B.goto(BASE + '#/retours');
    await B.waitForSelector('.fb');
    if (await B.getByRole('tab', { name: /Demandes/ }).count()) throw new Error('Léa voit les demandes sur les données');
    await shot(B, '22-retours-lea');
    await B.goto(BASE + '#/accueil');
    await B.waitForSelector('.dash .card');
    await shot(B, '23-accueil-lea-fin');

    log('admin : nomme Léa administratrice, puis la remet collaboratrice');
    await A.goto(BASE + '#/equipe');
    await A.locator('.member', { hasText: 'Léa Martin' }).getByRole('button', { name: 'Administrateur' }).click();
    await A.locator('.member', { hasText: 'Léa Martin' }).getByText('Administrateur', { exact: true }).first().waitFor();
    await B.goto(BASE + '#/equipe');
    await B.getByText('Inviter quelqu’un').waitFor();
    await shot(B, '23b-lea-administratrice');
    if (await B.locator('.member', { hasText: 'Ambroise' }).locator('.mem-perms').count()) throw new Error('Léa peut modifier le créateur');
    if (await B.locator('.mem-perms').getByRole('button', { name: 'Administrateur' }).count()) throw new Error('Léa peut nommer des administrateurs');
    await A.locator('.member', { hasText: 'Léa Martin' }).getByRole('button', { name: 'Collaborateur' }).click();
    await B.getByText('Inviter quelqu’un').waitFor({ state: 'detached' });

    log('admin : retire les statistiques à Léa');
    await A.goto(BASE + '#/equipe');
    await A.locator('.member', { hasText: 'Léa Martin' }).getByLabel('Statistiques des joueurs').uncheck();
    await B.goto(BASE + '#/stats');
    await B.waitForTimeout(1500);
    if (!(await B.evaluate(() => location.hash)).includes('stats') || (await B.$('.st .tile'))) {
      if (await B.$('.st .tile')) throw new Error('Léa voit encore les statistiques');
    }
    const navText = await B.evaluate(() => document.querySelector('.tabbar').innerText + ' ' + document.querySelector('#nav')?.innerText);
    if (/Statistiques/.test(navText)) throw new Error('le menu de Léa montre encore les statistiques');

    log('léa : se déconnecte');
    await B.goto(BASE + '#/compte');
    await B.getByRole('button', { name: 'Se déconnecter' }).click();
    await B.getByRole('button', { name: 'Se connecter' }).waitFor();

    if (errors.length) { console.log('Erreurs dans les pages :\n' + errors.join('\n')); throw new Error(errors.length + ' erreur(s) dans les pages'); }
    console.log('OK');
  } catch (e) {
    console.log(`ÉCHEC à l’étape « ${step} » : ${e.message}`);
    await shot(A, 'echec-admin').catch(() => {}); await shot(B, 'echec-lea').catch(() => {});
    if (errors.length) console.log(errors.join('\n'));
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
