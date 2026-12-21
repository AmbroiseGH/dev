# Tests de l’appli Dev

Tout se teste sans toucher la vraie base : sur les émulateurs Firebase (Authentication et Realtime Database), avec de fausses données.

## Prérequis
- Node 18 ou plus, Python 3 avec Pillow, Java 21 ou plus (pour les émulateurs), Playwright (`require('playwright')`).
- firebase-tools : `npm i firebase-tools` dans un dossier à part (par exemple `~/devtools`).

## Lancer
```sh
# 1. les émulateurs (dans le dossier du dépôt : firebase.json donne les ports 9099 et 9000)
npx firebase emulators:start --only auth,database --project demo-ifmkgames

# 2. l'appli
python3 -m http.server 8090 --bind 127.0.0.1

# 3. les règles : 290 vérifications d'accès (compte par compte)
node tests/rules.mjs

# 4. le parcours complet dans un navigateur : l'administrateur (ordinateur) et une collaboratrice (iPhone)
node tests/e2e.cjs [dossier des captures]

# 5. les réactions emoji, avec les anciennes règles puis les nouvelles (remet la base à zéro : pas en même temps que les autres)
node tests/reactions.cjs [dossier des captures]
```
Le parcours remet la base à zéro, la remplit avec `tests/fake.py`, puis crée les comptes, accepte la collaboratrice, écrit des objectifs, confie une tâche (avec des PDF de référence : miniatures, aperçu page par page et zoom sur ordinateur et téléphone, PDF protégé et PDF abîmé), rend une image, la valide, vérifie qu’elle est verrouillée (plus de rendu ni de modification, commentaires possibles), la rouvre, l’archive et la retrouve avec la barre de filtres (aussi sur téléphone), lit « Mon temps de travail », sort puis archive une mise à jour, envoie une idée et un bug avec capture, discute dans le chat, lance un vote d’équipe (vote, mot, clôture), ouvre les statistiques, les retours, le trombinoscope et les demandes sur les données, retire un accès et vérifie qu’il disparaît. Il finit par « OK », ou par « ÉCHEC » avec une capture `echec-*.png`. FILES (par défaut /tmp/devwork) doit contenir `pascale.png`, `capture.png` et `notes.txt` ; les PDF de test sont dans `tests/pdf/` (1 page, 35 pages, protégé par le mot de passe « secret », abîmé).

## Mails des tâches
`node tests/mails.mjs` : la logique du script `outils/mails-taches.gs` (attente de 5 minutes relancée à chaque ajout, un seul mail par personne, personne prévenu deux fois) et celle des mails de mise à jour (`nouveautes.json` bien formé, une seule annonce par nouveauté).

## Ouvrir l’appli sur les émulateurs
http://127.0.0.1:8090/?emu : l’appli se branche sur les émulateurs. Pour devenir administrateur, mettre `owner` dans localStorage `coc-dash-key` (l’émulateur accepte ce faux secret).

## Après un changement des règles du formulaire
```sh
python3 outils/fusionner-regles.py <formulaire/regles-firebase.json du dépôt clashofcabs> regles-firebase.json
node tests/rules.mjs
```

## Avancée de l’équipe
`node tests/activite.mjs` : le bilan par semaine (lundi au dimanche, totaux de l’équipe et de chacun, 8 dernières semaines), le temps par type et le total depuis le début.
