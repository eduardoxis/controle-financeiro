// ============================================
// users.js - Página "Usuários" (somente ADM)
// ============================================

import { db } from "../firebase/firebase.js";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { cadastrarUsuario, enviarRedefinicaoSenha } from "../firebase/auth.js";
import { toast, confirmar, abrirModal, fecharModal, loading } from "../services/ui.js";
import { validarEmail, validarSenha, validarObrigatorio } from "../utils/validation.js";
import { iniciais } from "../utils/format.js";

let unsubscribe = null;

export function iniciarPaginaUsuarios(usuario) {
  const container = document.getElementById("usuarios-container");

  if (usuario.perfil?.cargo !== "adm") {
    container.innerHTML = `<div class="empty-state">Você não tem permissão para acessar esta página.</div>`;
    return { destruir: () => {} };
  }

  container.innerHTML = `
    <div class="table-card">
      <div class="table-card-header">
        <h3>Usuários do sistema</h3>
        <button class="btn btn-primary btn-sm" id="btn-novo-usuario">+ Novo usuário</button>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>Usuário</th><th>E-mail</th><th>Cargo</th><th class="col-acoes">Ações</th></tr>
          </thead>
          <tbody id="usuarios-tbody">
            <tr><td colspan="4"><div class="skeleton" style="height:40px;"></div></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("btn-novo-usuario").addEventListener("click", abrirModalNovoUsuario);

  unsubscribe = onSnapshot(collection(db, "users"), (snap) => {
    const usuarios = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderizarTabela(usuarios, usuario);
  });

  return { destruir: () => unsubscribe && unsubscribe() };
}

function renderizarTabela(usuarios, usuarioLogado) {
  const tbody = document.getElementById("usuarios-tbody");
  if (!tbody) return;

  if (usuarios.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="empty-state">Nenhum usuário cadastrado.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = usuarios
    .map(
      (u) => `
      <tr>
        <td data-label="Usuário">
          <div class="flex gap-8" style="align-items:center;">
            <div class="sidebar-user .avatar" style="width:30px;height:30px;border-radius:50%;background:var(--color-primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">${iniciais(u.nome)}</div>
            ${u.nome || "-"}
          </div>
        </td>
        <td data-label="E-mail">${u.email || "-"}</td>
        <td data-label="Cargo">
          <span class="badge ${u.cargo === "adm" ? "badge-info" : "badge-success"}">${u.cargo === "adm" ? "Administrador" : "Usuário"}</span>
        </td>
        <td data-label="Ações" class="col-acoes">
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" data-senha="${u.id}" type="button">Redefinir senha</button>
            <button class="btn-icon" title="Alternar cargo" data-alternar="${u.id}" data-cargo="${u.cargo}" ${u.id === usuarioLogado.uid ? "disabled" : ""}>🔄</button>
            <button class="btn-icon" title="Excluir" data-excluir="${u.id}" ${u.id === usuarioLogado.uid ? "disabled" : ""}>🗑️</button>
          </div>
        </td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("[data-senha]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const alvo = usuarios.find((u) => u.id === btn.dataset.senha);
      if (!alvo || !validarEmail(alvo.email || "")) {
        return toast("Este usuário não possui um e-mail válido.", "error");
      }
      btn.disabled = true;
      try {
        const ok = await confirmar({
          titulo: "Redefinir senha",
          mensagem: "Enviar ao e-mail cadastrado um link para o usuário escolher uma nova senha?",
          textoConfirmar: "Enviar link",
          perigo: false,
        });
        if (!ok) return;
        await enviarRedefinicaoSenha(alvo.email);
        toast("Solicitação enviada. Oriente o usuário a conferir o e-mail e o spam.", "success");
      } catch (erro) {
        const mensagem = erro.code === "auth/too-many-requests"
          ? "Muitas tentativas. Aguarde antes de tentar novamente."
          : "Não foi possível enviar o link. Confira o e-mail e tente novamente.";
        toast(mensagem, "error");
      } finally {
        btn.disabled = false;
      }
    });
  });

  tbody.querySelectorAll("[data-alternar]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const novoCargo = btn.dataset.cargo === "adm" ? "user" : "adm";
      await updateDoc(doc(db, "users", btn.dataset.alternar), { cargo: novoCargo });
      toast("Cargo atualizado com sucesso!", "success");
    });
  });

  tbody.querySelectorAll("[data-excluir]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmar({
        titulo: "Excluir usuário",
        mensagem: "O usuário perderá acesso ao sistema. Deseja continuar?",
        textoConfirmar: "Excluir",
      });
      if (!ok) return;
      await deleteDoc(doc(db, "users", btn.dataset.excluir));
      toast("Usuário removido do sistema.", "success");
    });
  });
}

function abrirModalNovoUsuario() {
  const backdrop = abrirModal(`
    <div class="modal-header">
      <h3>Novo usuário</h3>
      <button class="modal-close-btn" data-fechar>✕</button>
    </div>
    <div class="modal-body">
      <div class="field"><label>Nome</label><input type="text" class="input" id="novo-nome" /></div>
      <div class="field"><label>E-mail</label><input type="email" class="input" id="novo-email" /></div>
      <div class="field">
        <label for="novo-senha">Senha provisória</label>
        <div class="usuario-senha-field">
          <input type="password" class="input" id="novo-senha" autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
          <button type="button" class="btn-icon" id="alternar-novo-senha" aria-label="Mostrar senha" title="Mostrar senha" aria-controls="novo-senha" aria-pressed="false">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              <path data-olho-risco d="M3 3l18 18" hidden />
            </svg>
          </button>
        </div>
      </div>
      <div class="field">
        <label>Cargo</label>
        <select class="input" id="novo-cargo">
          <option value="user">Usuário</option>
          <option value="adm">Administrador</option>
        </select>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" data-fechar>Cancelar</button>
      <button class="btn btn-primary" id="salvar-novo-usuario">Cadastrar</button>
    </div>
  `);

  backdrop.querySelectorAll("[data-fechar]").forEach((btn) => btn.addEventListener("click", () => fecharModal(backdrop)));

  backdrop.querySelector("#alternar-novo-senha").addEventListener("click", (evento) => {
    const campo = backdrop.querySelector("#novo-senha");
    const botao = evento.currentTarget;
    const mostrar = campo.type === "password";
    campo.type = mostrar ? "text" : "password";
    const rotulo = mostrar ? "Ocultar senha" : "Mostrar senha";
    botao.setAttribute("aria-label", rotulo);
    botao.title = rotulo;
    botao.setAttribute("aria-pressed", String(mostrar));
    botao.querySelector("[data-olho-risco]").toggleAttribute("hidden", !mostrar);
  });

  backdrop.querySelector("#salvar-novo-usuario").addEventListener("click", async () => {
    const nome = backdrop.querySelector("#novo-nome").value.trim();
    const email = backdrop.querySelector("#novo-email").value.trim();
    const senha = backdrop.querySelector("#novo-senha").value;
    const cargo = backdrop.querySelector("#novo-cargo").value;

    if (!validarObrigatorio(nome)) return toast("Informe o nome.", "error");
    if (!validarEmail(email)) return toast("E-mail inválido.", "error");
    if (!validarSenha(senha)) return toast("A senha deve ter ao menos 6 caracteres.", "error");

    try {
      loading(true);
      await cadastrarUsuario(email, senha, nome, cargo);
      loading(false);
      toast("Usuário cadastrado com sucesso!", "success");
      fecharModal(backdrop);
    } catch (erro) {
      loading(false);
      console.error(erro);
      toast("Erro ao cadastrar usuário: " + (erro.message || ""), "error");
    }
  });
}
