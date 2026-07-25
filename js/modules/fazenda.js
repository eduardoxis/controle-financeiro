// ============================================
// fazenda.js - Página "Fazenda Boa Vista"
// Colunas: Data | Produto/Serviço | Valor
// ============================================

import { criarPlanilha } from "../services/sheetFactory.js";

export function iniciarPaginaFazenda(usuario) {
  const planilha = criarPlanilha({
    colecao: "fazendaBoaVista",
    campoDescricao: "produto",
    rotuloDescricao: "Produto / Serviço",
    containerId: "fazenda-container",
    usuario,
  });
  planilha.iniciar();
  return planilha;
}
