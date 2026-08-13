// ============================================
// firestore.js - Funções genéricas de CRUD + tempo real
// Reutilizado pelas planilhas "fazendaBoaVista" e "lacerda"
// ============================================

import { db } from "./firebase.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  getDocs,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

/**
 * Escuta em tempo real uma coleção, ordenada por campo (padrão: data desc).
 * Retorna a função "unsubscribe" para parar de escutar.
 */
export function escutarColecao(nomeColecao, callback, campoOrdenacao = "data", direcao = "desc") {
  const q = query(collection(db, nomeColecao), orderBy(campoOrdenacao, direcao));
  return onSnapshot(
    q,
    (snapshot) => {
      const registros = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(registros);
    },
    (erro) => {
      console.error(`Erro ao escutar coleção ${nomeColecao}:`, erro);
    }
  );
}

/**
 * Adiciona um novo registro à coleção.
 */
export async function adicionarRegistro(nomeColecao, dados, uidCriador) {
  return addDoc(collection(db, nomeColecao), {
    ...dados,
    criadoPor: uidCriador,
    criadoEm: serverTimestamp(),
  });
}

/**
 * Atualiza um registro existente.
 */
export async function atualizarRegistro(nomeColecao, id, dados) {
  return updateDoc(doc(db, nomeColecao, id), dados);
}

/**
 * Exclui um registro.
 */
export async function excluirRegistro(nomeColecao, id) {
  return deleteDoc(doc(db, nomeColecao, id));
}

/**
 * Busca todos os registros de uma vez (usado na exportação Excel/CSV).
 */
export async function buscarTodos(nomeColecao) {
  const snap = await getDocs(collection(db, nomeColecao));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Insere vários registros de uma vez (usado na importação de Excel).
 * O Firestore permite no máximo 500 operações por batch.
 */
export async function inserirEmLote(nomeColecao, registros, uidCriador) {
  const CHUNK = 450;
  for (let i = 0; i < registros.length; i += CHUNK) {
    const batch = writeBatch(db);
    const parte = registros.slice(i, i + CHUNK);
    parte.forEach((registro) => {
      const ref = doc(collection(db, nomeColecao));
      batch.set(ref, {
        ...registro,
        criadoPor: uidCriador,
        criadoEm: serverTimestamp(),
      });
    });
    await batch.commit();
  }
}

// ============================================
// Auditoria - log imutável de criação/edição/exclusão
// ============================================

/**
 * Registra um evento de auditoria (criar | editar | excluir).
 * evento: { colecao, docId, planilha, acao, uidUsuario, nomeUsuario, antes, depois }
 */
export async function registrarAuditoria(evento) {
  return addDoc(collection(db, "auditoria"), {
    ...evento,
    criadoEm: serverTimestamp(),
  });
}

/**
 * Escuta em tempo real o log de auditoria (mais recentes primeiro).
 */
export function escutarAuditoria(callback, quantidadeMax = 300) {
  const q = query(collection(db, "auditoria"), orderBy("criadoEm", "desc"), limit(quantidadeMax));
  return onSnapshot(
    q,
    (snapshot) => {
      const registros = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(registros);
    },
    (erro) => {
      console.error("Erro ao escutar auditoria:", erro);
    }
  );
}
