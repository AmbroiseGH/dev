/* Où l'appli trouve la base Firebase « ifmkgames ».
   Ces valeurs sont publiques par nature : elles disent seulement à quel projet parler.
   Ce qui protège les données, ce sont les comptes et le fichier de règles (regles-firebase.json). */
export const FIREBASE = {
  apiKey: 'AIzaSyAdsJb_dO48lX1J0nwBdsLQdIqy9hmjDis',   // Paramètres du projet › Général › Vos applications › dev
  authDomain: 'ifmkgames.firebaseapp.com',
  databaseURL: 'https://ifmkgames-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'ifmkgames',
  messagingSenderId: '349981378553',
  appId: '1:349981378553:web:035fbcef2d3fa685bf9f28'
};

/* Tests : ?emu sur localhost branche l'appli sur les émulateurs Firebase (tests/README). */
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const EMU = LOCAL && new URLSearchParams(location.search).has('emu');
export const EMU_HOST = '127.0.0.1';
export const CONFIG = EMU ? { ...FIREBASE, apiKey: 'demo-key', projectId: 'demo-ifmkgames', authDomain: 'demo-ifmkgames.firebaseapp.com' } : FIREBASE;
export const READY = !!CONFIG.apiKey;

/* Les jeux et leurs adresses (pré-remplis à la première ouverture, modifiables ensuite par l'administrateur). */
export const SITE = 'https://ambroisegh.github.io';
/* Le navigateur où l'administrateur ouvre stats.html garde le secret de la base sous cette clé
   (même origine ambroisegh.github.io) : il sert une seule fois, à désigner l'administrateur. */
export const SECRET_KEY = 'coc-dash-key';
