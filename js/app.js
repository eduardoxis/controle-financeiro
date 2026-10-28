// ============================================
// app.js - Ponto de entrada do dashboard
// Controla autenticação, sidebar, navegação entre páginas (SPA por hash)
// ============================================

import { observarAuth, logout, ehAdm } from "./firebase/auth.js";
import { iniciarDashboard } from "./modules/dashboard.js";
import { iniciarPaginaFazenda } from "./modules/fazenda.js";
import { iniciarPaginaLacerda } from "./modules/lacerda.js";
import { iniciarPaginaValentina } from "./modules/valentina.js";
import { iniciarPaginaUsuarios } from "./modules/users.js";
import { iniciarPaginaAuditoria } from "./modules/auditoria.js";
import { iniciais } from "./utils/format.js";
import { toast } from "./services/ui.js";
import { iniciarBackup, iniciarConfiguracoes, avisoBackup } from "./modules/backup.js";

const PAGINAS = {
  configuracoes: { titulo: "Configurações", iniciar: iniciarConfiguracoes },
  backup: { titulo: "Backup", iniciar: iniciarBackup, somenteAdm: true },
  dashboard: { titulo: "Dashboard", iniciar: iniciarDashboard },
  fazenda: { titulo: "Fazenda Boa Vista", iniciar: iniciarPaginaFazenda },
  lacerda: { titulo: "Lacerda", iniciar: iniciarPaginaLacerda },
  valentina: { titulo: "Valentina", iniciar: iniciarPaginaValentina },
  usuarios: { titulo: "Usuários", iniciar: iniciarPaginaUsuarios, somenteAdm: true },
  auditoria: { titulo: "Auditoria", iniciar: iniciarPaginaAuditoria, somenteAdm: true },
};

let usuarioAtual = null;
let paginaAtivaController = null;

observarAuth((user, perfil) => {
  if (!user) {
    window.location.href = "pages/login.html";
    return;
  }
  usuarioAtual = { uid: user.uid, perfil };
  montarShellDashboard();
  avisoBackup(usuarioAtual);
  navegar(location.hash.replace("#", "") || "dashboard");
});

window.addEventListener("hashchange", () => {
  navegar(location.hash.replace("#", "") || "dashboard");
});

function montarShellDashboard() {
  document.getElementById("user-nome").textContent = usuarioAtual.perfil?.nome || "Usuário";
  document.getElementById("user-cargo").textContent = ehAdm(usuarioAtual.perfil) ? "Administrador" : "Usuário";
  document.getElementById("user-avatar").textContent = iniciais(usuarioAtual.perfil?.nome || "U");

  if (!ehAdm(usuarioAtual.perfil)) {
    document.querySelectorAll("[data-somente-adm]").forEach((el) => el.remove());
  }

  document.getElementById("btn-sair").addEventListener("click", async () => {
    await logout();
    window.location.href = "pages/login.html";
  });

  // Sidebar mobile
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  const hamburger = document.getElementById("hamburger-btn");
  function abrirSidebar() {
    sidebar.classList.add("open");
    overlay.classList.add("show");
  }
  function fecharSidebar() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  }
  hamburger?.addEventListener("click", abrirSidebar);
  overlay?.addEventListener("click", fecharSidebar);

  document.querySelectorAll(".nav-item[data-pagina]").forEach((link) => {
    link.addEventListener("click", () => fecharSidebar());
  });
}

function navegar(nomePagina) {
  const pagina = PAGINAS[nomePagina] || PAGINAS.dashboard;

  if (pagina.somenteAdm && !ehAdm(usuarioAtual.perfil)) {
    toast("Você não tem permissão para acessar essa página.", "error");
    location.hash = "dashboard";
    return;
  }

  document.querySelectorAll(".nav-item[data-pagina]").forEach((link) => {
    link.classList.toggle("active", link.dataset.pagina === nomePagina);
  });
  document.getElementById("topbar-titulo").textContent = pagina.titulo;

  document.querySelectorAll(".page-view").forEach((el) => el.classList.add("hidden"));
  const view = document.getElementById(`view-${nomePagina}`) || document.getElementById("view-dashboard");
  view.classList.remove("hidden");

  if (paginaAtivaController?.destruir) paginaAtivaController.destruir();
  paginaAtivaController = pagina.iniciar(usuarioAtual);
}
