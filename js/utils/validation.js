// ============================================
// validation.js - Validações de formulário
// ============================================

export function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function validarSenha(senha) {
  return String(senha).length >= 6;
}

export function validarObrigatorio(valor) {
  return valor !== undefined && valor !== null && String(valor).trim() !== "";
}

export function validarValorPositivo(valor) {
  return Number(valor) > 0;
}

/**
 * Valida os campos de um registro de planilha (data, descrição, valor).
 * Retorna { valido: boolean, erros: { campo: mensagem } }
 */
export function validarRegistro({ data, descricao, valor }) {
  const erros = {};
  if (!validarObrigatorio(data)) erros.data = "Informe a data.";
  if (!validarObrigatorio(descricao)) erros.descricao = "Informe a descrição.";
  if (!validarValorPositivo(valor)) erros.valor = "Informe um valor maior que zero.";
  return { valido: Object.keys(erros).length === 0, erros };
}
