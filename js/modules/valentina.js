// ============================================
// valentina.js - Página "Valentina"
// Colunas: Data | Descrição | Valor
// ============================================

import { criarPlanilha } from "../services/sheetFactory.js";

export function iniciarPaginaValentina(usuario) {
  const planilha = criarPlanilha({
    colecao: "valentina",
    campoDescricao: "descricao",
    rotuloDescricao: "Descrição",
    containerId: "valentina-container",
    usuario,
    tituloPlanilha: "Valentina",
  });
  planilha.iniciar();
  return planilha;
}
