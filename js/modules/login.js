// ============================================
// login.js - Lógica da página de login
// ============================================

import { login, observarAuth } from "../firebase/auth.js";
import { validarEmail, validarObrigatorio } from "../utils/validation.js";

const form = document.getElementById("login-form");
const errorBox = document.getElementById("login-error");
const btnEntrar = document.getElementById("btn-entrar");

// Se já estiver logado, redireciona direto para o dashboard.
observarAuth((user) => {
  if (user && window.location.pathname.includes("login.html")) {
    window.location.href = "../index.html";
  }
});

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  esconderErro();

  const email = document.getElementById("login-email").value.trim();
  const senha = document.getElementById("login-senha").value;
  const manterLogado = document.getElementById("login-manter")?.checked ?? true;

  if (!validarEmail(email)) return mostrarErro("Digite um e-mail válido.");
  if (!validarObrigatorio(senha)) return mostrarErro("Digite sua senha.");

  definirCarregando(true);
  try {
    await login(email, senha, manterLogado);
    window.location.href = "../index.html";
  } catch (erro) {
    definirCarregando(false);
    mostrarErro(mensagemErroAmigavel(erro.code));
  }
});

function mensagemErroAmigavel(code) {
  const mapa = {
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Usuário não encontrado.",
    "auth/too-many-requests": "Muitas tentativas. Tente novamente mais tarde.",
    "auth/invalid-email": "E-mail inválido.",
  };
  return mapa[code] || "Não foi possível entrar. Tente novamente.";
}

function mostrarErro(msg) {
  errorBox.textContent = msg;
  errorBox.classList.add("show");
}
function esconderErro() {
  errorBox.classList.remove("show");
  errorBox.textContent = "";
}
function definirCarregando(estado) {
  btnEntrar.disabled = estado;
  btnEntrar.innerHTML = estado ? '<div class="spinner" style="border-color:rgba(255,255,255,0.4);border-top-color:#fff;"></div> Entrando...' : "Entrar";
}
