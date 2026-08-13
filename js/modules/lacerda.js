// ============================================
// lacerda.js - Página "Lacerda"
// Colunas: Data | Descrição | Valor
// ============================================

import { criarPlanilha } from "../services/sheetFactory.js";

export function iniciarPaginaLacerda(usuario) {
  const planilha = criarPlanilha({
    colecao: "lacerda",
    campoDescricao: "descricao",
    rotuloDescricao: "Descrição",
    containerId: "lacerda-container",
    usuario,
    tituloPlanilha: "Lacerda",
  });
  planilha.iniciar();
  return planilha;
}
