/* Ce que l'appli contient à sa première ouverture (l'administrateur peut tout modifier ensuite). */
import { SITE } from './config.js';

export const SEED_JEUX = {
  coc: {
    nom: 'Clash of Cab’s', ordre: 1, couleur: '#2f6fd6',
    accroche: 'Le jeu de gestion de cabinet de kiné de la promo : de l’installation jusqu’à son propre cabinet.',
    liens: {
      a: { nom: 'Version promo', url: `${SITE}/clashofcabs/`, desc: 'La version que joue la promo.', jouer: true, ordre: 1 },
      b: { nom: 'Beta Environment', url: `${SITE}/clashofcabs-beta/`, desc: 'Les mises à jour en préparation, avec leur propre sauvegarde.', jouer: true, ordre: 2 }
    },
    infos: `# En bref
Clash of Cab’s est un jeu pédagogique de gestion de cabinet de kinésithérapie (projet K5, UE14). On y vit la carrière d’un ou d’une jeune kiné : les démarches d’installation, les remplacements, l’assistanat, puis son propre cabinet. Chaque patient est un cas clinique tiré des cours de l’école : on choisit la bonne prise en charge (ou la réorientation devant un drapeau rouge), puis la bonne cotation NGAP.

Le jeu se joue dans le navigateur, sur téléphone comme sur ordinateur, et s’installe comme une appli.

# Les deux versions
- **Version promo** : celle que joue la promo. On n’y touche que pour corriger un bug urgent.
- **Beta Environment** : la version de travail. Les mises à jour y sont construites et testées avant d’arriver chez les joueurs. Elle a sa propre sauvegarde : on peut tout y essayer sans abîmer sa partie.

# La carrière
1. Les démarches : Ordre des MK, URSSAF, CARPIMKO, assurances, syndicats.
2. Les remplacements, chez Thomas (Mérignac) et chez Julien (Maransin) : 12 mois de remplacement.
3. L’assistanat chez Mathieu, à La Réunion.
4. Son propre cabinet, ses assistants et leurs redevances.
5. Les missions : Chad Cook au Michigan, puis Suzie Taillebois sur la Lune, qui termine le jeu.

En chemin : les contrôles de la CPAM, les incidents et la chambre disciplinaire, les supermarchés, et le cachot de Yan Ducachot.

# Les cartes
Cinq cartes : Mérignac, Maransin, La Réunion, le Michigan et la Lune.

# Le Kinédex
22 cartes de personnages à collectionner. On gagne 200 cartes Vitale par bonne réponse à un passant, et le « Coffre kiné » coûte 1000 cartes Vitale. Un coffre donne 3 cartes différentes ; on compose une équipe de 8 cartes.

Les 22 cartes : Thomas Cassmoildeau, Julien Coulommiers, Mathieu Motpourmot, Pascale Matué, Chad Cook, Suzie Taillebois, Alexandre Klopp, Mickaël Million, Sébastien Saccharose, Florent Céplula, Doc Échografikos, Yan Ducachot, Marvin URSSAF, Ninassurance, le Gobelin de l’Assurance Maladie, Étienne Poulet, Gabriel, Mathis, Paul Have You Seen, Clément Drill UK, Ambroise et Damien.

# Pour les dessins
- Envoie des **PNG avec transparence** (ou WebP), en grand : le jeu fabrique lui-même ses copies légères pour les téléphones.
- Le jeu est en paysage, sur une scène de 1920 × 1080.
- Une carte du Kinédex : 660 × 960 pixels. Un portrait : environ 815 × 1086. Une icône de personnage : 180 × 180. Une carte de ville : 2508 × 1672.
- Un nouveau personnage a un portrait par humeur (il réfléchit, il est content, il est ravi ou effrayé), sur fond transparent.

# Pour les sons
- MP3 ou WAV, sans silence au début. Une musique doit pouvoir tourner en boucle.

# Les règles du projet
- Tous les textes du jeu sont en français.
- Le contenu pédagogique reste exact (Ordre des MK, URSSAF, CARPIMKO, CPAM, NGAP). Dans le doute, on le signale plutôt que d’inventer.
- Un dessin, un son ou un texte se rend dans sa tâche, ici, dans l’appli.`
  },
  bb: {
    nom: 'Beast Brawl!', ordre: 2, couleur: '#1a8f4a',
    accroche: 'Combats d’animaux en temps réel, en format portrait.',
    liens: {
      a: { nom: 'Jouer', url: `${SITE}/beastbrawl/`, desc: 'La version en ligne.', jouer: true, ordre: 1 }
    },
    infos: `# En bref
Beast Brawl! est un jeu de combat d’animaux en temps réel, en format portrait, qui se joue dans le navigateur. On compose un deck de cartes d’animaux, on les envoie dans l’arène grâce à l’Aura et on gagne des trophées.

# Dans le jeu
- Des cartes d’animaux, avec leurs raretés.
- Six coffres : Rustique, Sauvage, Blindé, Mystique, Doré et Royal.
- Cinq arènes, débloquées avec les trophées.
- Barnabé, qui guide le tutoriel.`
  }
};

export const SEED_MAJ = {
  jeu: 'coc', nom: 'Mise à jour de Noël', ordre: 1,
  texte: 'La grosse mise à jour de Noël, préparée dans la Beta Environment avant d’arriver chez les joueurs.'
};
