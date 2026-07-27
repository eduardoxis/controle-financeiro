// ============================================
// firebase.js - Inicialização do Firebase
// ============================================
// Substitua os valores abaixo pelas credenciais do SEU projeto Firebase.
// Console: https://console.firebase.google.com/

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  getFirestore,
  enableIndexedDbPersistence,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAkf9uP4Q47oIlLnVvzHUKXgORVO9kk3PE",
  authDomain: "controle-financeiro-2e6f6.firebaseapp.com",
  projectId: "controle-financeiro-2e6f6",
  storageBucket: "controle-financeiro-2e6f6.firebasestorage.app",
  messagingSenderId: "585342714562",
  appId: "1:585342714562:web:f7196808b4103c9f0f315b",
  measurementId: "G-KC3M01KQ89",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Mantém o usuário logado (persistência local)
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error("Erro ao configurar persistência de autenticação:", err);
});

// Ativa cache offline do Firestore (persistência local)
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === "failed-precondition") {
    console.warn("Persistência offline não ativada: múltiplas abas abertas.");
  } else if (err.code === "unimplemented") {
    console.warn("Persistência offline não suportada neste navegador.");
  }
});
