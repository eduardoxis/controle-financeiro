// ============================================
// ui.js - Toasts, modal de confirmação e loading
// (não estava na lista original de /services, mas é usado por
//  todos os módulos para manter o código sem duplicação)
// ============================================

let toastContainer = null;

function getToastContainer() {
  if (!toastContainer) {
    toastContainer = document.createElement("div");
    toastContainer.className = "toast-container";
    document.body.appendChild(toastContainer);
  }
  return toastContainer;
}

const ICONS = {
  success: "✅",
  error: "⚠️",
  warning: "⏰",
  info: "ℹ️",
};

/**
 * Mostra uma notificação toast temporária.
 */
export function toast(mensagem, tipo = "info", duracaoMs = 3500) {
  const container = getToastContainer();
  const el = document.createElement("div");
  el.className = `toast ${tipo}`;
  el.innerHTML = `<span>${ICONS[tipo] || ""}</span><span>${mensagem}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(20px)";
    setTimeout(() => el.remove(), 200);
  }, duracaoMs);
}

/**
 * Exibe/oculta um overlay de carregamento em tela cheia.
 */
export function loading(mostrar) {
  let overlay = document.getElementById("global-loading-overlay");
  if (mostrar) {
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "global-loading-overlay";
      overlay.className = "loading-overlay";
      overlay.innerHTML = `<div class="spinner"></div>`;
      document.body.appendChild(overlay);
    }
  } else if (overlay) {
    overlay.remove();
  }
}

/**
 * Abre um modal de confirmação (ex: excluir registro).
 * Retorna uma Promise<boolean>.
 */
export function confirmar({
  titulo = "Confirmar ação",
  mensagem = "Tem certeza que deseja continuar?",
  textoConfirmar = "Confirmar",
  textoCancelar = "Cancelar",
  perigo = true,
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal-box modal-sm">
        <div class="modal-body text-center">
          <div class="modal-icon-alert">${perigo ? "🗑️" : "❓"}</div>
          <h3 style="margin-bottom:8px;">${titulo}</h3>
          <p class="text-muted">${mensagem}</p>
        </div>
        <div class="modal-footer" style="justify-content:center;">
          <button class="btn btn-secondary" data-action="cancelar">${textoCancelar}</button>
          <button class="btn ${perigo ? "btn-danger" : "btn-primary"}" data-action="confirmar">${textoConfirmar}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    function fechar(resultado) {
      backdrop.remove();
      resolve(resultado);
    }

    backdrop.querySelector('[data-action="cancelar"]').onclick = () => fechar(false);
    backdrop.querySelector('[data-action="confirmar"]').onclick = () => fechar(true);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) fechar(false);
    });
  });
}

/**
 * Abre um modal genérico a partir de um HTML interno.
 * Retorna o elemento backdrop, para o módulo chamador controlar o fechamento.
 */
export function abrirModal(innerHTML, { tamanho = "" } = {}) {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<div class="modal-box ${tamanho}">${innerHTML}</div>`;
  document.body.appendChild(backdrop);

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) fecharModal(backdrop);
  });

  return backdrop;
}

export function fecharModal(backdrop) {
  backdrop?.remove();
}
