/* Firebase : comptes (Authentication) et base temps réel (Realtime Database « ifmkgames »).
   La bibliothèque officielle est servie par l'appli elle-même (vendor/firebase, version 13.5.1, licence Apache 2.0). */
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, GoogleAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut
} from '../vendor/firebase/firebase-auth.js';
import {
  getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, push, onValue, onChildAdded, onChildRemoved, onChildChanged,
  query, orderByKey, startAt, limitToLast, serverTimestamp, onDisconnect
} from '../vendor/firebase/firebase-database.js';
import { CONFIG, EMU, EMU_HOST, READY } from './config.js';

export let auth = null, db = null;
if (READY) {
  const app = initializeApp(CONFIG);
  auth = getAuth(app);
  db = getDatabase(app);
  if (EMU) {
    connectAuthEmulator(auth, `http://${EMU_HOST}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, EMU_HOST, 9000);
  }
}

/* ---------- comptes ---------- */
export const onAuth = (cb) => (auth ? onAuthStateChanged(auth, cb) : (cb(null), () => {}));
export const loginGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const loginMail = (mail, pass) => signInWithEmailAndPassword(auth, mail, pass);
export async function signupMail(mail, pass, nom) {
  const c = await createUserWithEmailAndPassword(auth, mail, pass);
  await updateProfile(c.user, { displayName: nom });
  return c;
}
export const resetMail = (mail) => sendPasswordResetEmail(auth, mail);
export const logout = () => signOut(auth);
export const providerOf = (user) => user?.providerData?.[0]?.providerId || 'password';

/* ---------- base ---------- */
export const R = (p) => ref(db, p);
export const val = async (p) => (await get(R(p))).val();
export const put = (p, v) => set(R(p), v);
export const patch = (p, v) => update(R(p), v);
export const del = (p) => remove(R(p));
export const newKey = (p) => push(R(p)).key;
export const TS = serverTimestamp;
export { query, orderByKey, startAt, limitToLast, onChildAdded, onChildRemoved, onChildChanged, onValue };

/* Écoute un chemin (ou une requête) ; renvoie la fonction qui arrête l'écoute. */
export function watch(p, cb, ...qs) {
  const r = qs.length ? query(R(p), ...qs) : R(p);
  return onValue(r, (s) => cb(s.val(), s), (e) => { console.warn('lecture refusée', p, e?.message); cb(null, null, e); });
}

/* Présence : « en ligne » tant que l'appli est ouverte. */
export function presence(uid) {
  const me = R('dev/presence/' + uid);
  return onValue(R('.info/connected'), (s) => {
    if (s.val() !== true) return;
    onDisconnect(me).remove().then(() => set(me, serverTimestamp())).catch(() => {});
  });
}

/* Écrit avec le secret de la base (REST), sans jamais le garder : sert à désigner l'administrateur. */
export async function putWithSecret(path, value, secret) {
  const base = EMU ? `http://${EMU_HOST}:9000/${path}.json?ns=${new URL(CONFIG.databaseURL).hostname.split('.')[0]}` : `${CONFIG.databaseURL}/${path}.json?auth=${encodeURIComponent(secret)}`;
  const r = await fetch(base, { method: 'PUT', body: JSON.stringify(value), headers: EMU ? { Authorization: 'Bearer ' + secret } : {} });
  if (r.status === 401 || r.status === 403) throw new Error('secret');
  if (!r.ok) throw new Error('HTTP ' + r.status);
}

/* Messages d'erreur de Firebase, en français. */
export function frError(e) {
  const c = e?.code || '', m = e?.message || String(e || '');
  const T = {
    'auth/invalid-email': 'Cette adresse e-mail n’est pas valide.',
    'auth/missing-email': 'Indique ton adresse e-mail.',
    'auth/user-not-found': 'Aucun compte avec cette adresse. Crée-en un.',
    'auth/wrong-password': 'Mot de passe incorrect.',
    'auth/invalid-credential': 'Adresse ou mot de passe incorrect.',
    'auth/invalid-login-credentials': 'Adresse ou mot de passe incorrect.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse : connecte-toi.',
    'auth/weak-password': 'Mot de passe trop court (6 caractères au moins).',
    'auth/missing-password': 'Indique ton mot de passe.',
    'auth/popup-closed-by-user': 'Fenêtre Google fermée avant la fin.',
    'auth/cancelled-popup-request': 'Fenêtre Google fermée avant la fin.',
    'auth/popup-blocked': 'Ton navigateur a bloqué la fenêtre Google : autorise les fenêtres pour ce site, ou utilise ton e-mail.',
    'auth/network-request-failed': 'Pas de connexion internet.',
    'auth/too-many-requests': 'Trop d’essais : attends quelques minutes.',
    'auth/operation-not-allowed': 'Ce mode de connexion n’est pas encore activé dans Firebase.',
    'auth/unauthorized-domain': 'Cette adresse n’est pas autorisée dans Firebase (Authentication › Paramètres › Domaines autorisés).',
    'auth/web-storage-unsupported': 'Ce navigateur bloque la connexion (mode privé ?).',
    'auth/operation-not-supported-in-this-environment': 'La connexion Google ne marche pas dans ce navigateur : ouvre l’appli dans Safari ou Chrome.',
    'PERMISSION_DENIED': 'Tu n’as pas la permission de faire ça.'
  };
  if (T[c]) return T[c];
  if (/permission[_ ]denied/i.test(m)) return T.PERMISSION_DENIED;
  if (/api-key-not-valid|invalid-api-key/.test(c + m)) return 'La configuration Firebase de l’appli est incorrecte.';
  return 'Une erreur est survenue : ' + (c || m);
}
