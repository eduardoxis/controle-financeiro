// ============================================
// auth.js - Funções de autenticação (Firebase Authentication)
// ============================================

import { auth, db, app } from "./firebase.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  getAuth,
  inMemoryPersistence,
  deleteUser,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

/**
 * Realiza login com e-mail e senha.
 * manterLogado: true = sessão persiste após fechar o navegador (padrão).
 * false = sessão é limpa ao fechar o navegador/aba.
 */
export async function login(email, senha, manterLogado = true) {
  await setPersistence(auth, manterLogado ? browserLocalPersistence : browserSessionPersistence);
  const cred = await signInWithEmailAndPassword(auth, email, senha);
  return cred.user;
}

/**
 * Cria um novo usuário (utilizado pelo ADM para cadastrar novos usuários,
 * ou para criar o primeiro usuário ADM do sistema).
 * cargo: "adm" | "user"
 */
export async function cadastrarUsuario(email, senha, nome, cargo = "user") {
  // Uma instância isolada preserva a sessão do administrador que grava o perfil.
  const cadastroApp = initializeApp(app.options, "cadastro-" + crypto.randomUUID());
  const cadastroAuth = getAuth(cadastroApp);
  try {
  await setPersistence(cadastroAuth, inMemoryPersistence);
  const cred = await createUserWithEmailAndPassword(cadastroAuth, email, senha);
  try { await setDoc(doc(db, "users", cred.user.uid), {
    nome,
    email,
    cargo,
    criadoEm: serverTimestamp(),
  }); } catch (erro) { await deleteUser(cred.user).catch(() => {}); throw erro; }
  return cred.user;
  } finally { await deleteApp(cadastroApp); }
}

/**
 * Encerra a sessão do usuário atual.
 */
export async function logout() {
  await signOut(auth);
}

export async function enviarRedefinicaoSenha(email) {
  auth.languageCode = "pt-BR";
  await sendPasswordResetEmail(auth, email);
}

/**
 * Busca o documento de perfil (nome/cargo) do usuário no Firestore.
 */
export async function getPerfilUsuario(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Observa mudanças no estado de autenticação.
 * callback recebe (user, perfil) — perfil é null se não logado.
 */
export function observarAuth(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null, null);
      return;
    }
    const perfil = await getPerfilUsuario(user.uid);
    callback(user, perfil);
  });
}

/**
 * Helpers de permissão.
 */
export function ehAdm(perfil) {
  return perfil?.cargo === "adm";
}
