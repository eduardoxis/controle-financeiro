// Formato independente da interface. O SDK é recebido para preservar os tipos nativos.
export const CATEGORIAS = { fazendaBoaVista: 'Fazenda Boa Vista', lacerda: 'Lacerda', valentina: 'Valentina', auditoria: 'Auditoria (somente exportação)' };
const proibido = chave => /^(senha|password|token|accessToken|refreshToken|idToken|apiKey|privateKey|secret|credential|credentials)$/i.test(chave.replace(/[_-]/g, ''));
export function codificar(v, sdk, nivel = 0) {
  if (nivel > 40) throw Error('Dados excedem a profundidade permitida.');
  if (v instanceof sdk.Timestamp) return ['timestamp', v.seconds, v.nanoseconds];
  if (v instanceof sdk.GeoPoint) return ['geo', v.latitude, v.longitude];
  if (v instanceof sdk.Bytes) return ['bytes', v.toBase64()];
  if (v instanceof sdk.DocumentReference) return ['ref', v.path];
  if (Array.isArray(v)) return ['array', v.map(x => codificar(x, sdk, nivel + 1))];
  if (v && typeof v === 'object') {
    if (Object.getPrototypeOf(v) !== Object.prototype) throw Error('Tipo não suportado no backup.');
    return ['map', Object.keys(v).sort().map(k => {
      if (proibido(k)) throw Error('Campo potencialmente secreto encontrado. O backup foi bloqueado.');
      return [k, codificar(v[k], sdk, nivel + 1)];
    })];
  }
  if (typeof v === 'number' && !Number.isFinite(v)) return ['numero', String(v)];
  if (v === null || ['string', 'boolean', 'number'].includes(typeof v)) return ['valor', v];
  throw Error('Valor não suportado.');
}
export function decodificar(v, sdk, db, nivel = 0) {
  if (!Array.isArray(v) || nivel > 40) throw Error('Estrutura de tipos inválida.');
  const [tipo, a, b] = v;
  if (tipo === 'timestamp' && v.length === 3 && Number.isInteger(a) && Number.isInteger(b)) return new sdk.Timestamp(a, b);
  if (tipo === 'geo' && v.length === 3 && Number.isFinite(a) && Number.isFinite(b)) return new sdk.GeoPoint(a, b);
  if (tipo === 'bytes' && v.length === 2 && typeof a === 'string') return sdk.Bytes.fromBase64String(a);
  if (tipo === 'ref' && v.length === 2 && typeof a === 'string' && /^(fazendaBoaVista|lacerda|valentina|users|auditoria)\/[^/]+$/.test(a)) return sdk.doc(db, a);
  if (tipo === 'numero' && v.length === 2 && ['NaN', 'Infinity', '-Infinity'].includes(a)) return Number(a);
  if (tipo === 'valor' && v.length === 2 && (a === null || typeof a === 'string' || typeof a === 'boolean' || (typeof a === 'number' && Number.isFinite(a)))) return a;
  if (tipo === 'array' && v.length === 2 && Array.isArray(a)) return a.map(x => decodificar(x, sdk, db, nivel + 1));
  if (tipo === 'map' && v.length === 2 && Array.isArray(a)) {
    const r = {};
    for (const p of a) {
      if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'string' || ['__proto__','constructor','prototype'].includes(p[0]) || proibido(p[0]) || Object.hasOwn(r,p[0])) throw Error('Campo inválido ou sensível.');
      r[p[0]] = decodificar(p[1], sdk, db, nivel + 1);
    }
    return r;
  }
  throw Error('Tipo de dado inválido ou referência incompatível.');
}
export function canonico(v) {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k)+':'+canonico(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
export async function hash(v) {
  const bytes = new TextEncoder().encode(canonico(v));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function validar(arquivo, projeto, sdk, db) {
  if (arquivo?.formato !== 'controle-financeiro' || arquivo.versao !== 2 || arquivo.projeto !== projeto || !Number.isFinite(Date.parse(arquivo.criadoEm))) throw Error('Formato, versão, data ou projeto incompatível. Use um backup versão 2 deste projeto.');
  const {integridade, ...conteudo} = arquivo;
  if (integridade !== await hash(conteudo)) throw Error('SHA-256 inválido: arquivo corrompido ou alterado.');
  if (!arquivo.colecoes || !Object.keys(arquivo.colecoes).length || !arquivo.quantidades) throw Error('Backup sem categorias.');
  const resultado = {};
  for (const [nome, itens] of Object.entries(arquivo.colecoes)) {
    if (!Object.hasOwn(CATEGORIAS,nome) || !Array.isArray(itens) || itens.length !== arquivo.quantidades[nome]) throw Error('Categoria ou contagem inválida.');
    const ids = new Set();
    resultado[nome] = itens.map(item => {
      if (typeof item.id !== 'string' || !item.id || item.id.includes('/') || /^(__.*__|\.|\.\.)$/.test(item.id) || new TextEncoder().encode(item.id).length > 1500 || ids.has(item.id)) throw Error('ID inválido ou duplicado.');
      ids.add(item.id);
      const dados = decodificar(item.dados,sdk,db);
      if (!dados || Object.getPrototypeOf(dados) !== Object.prototype) throw Error('Documento inválido.');
      if (nome !== 'auditoria') {
        const texto = nome === 'fazendaBoaVista' ? 'produto' : 'descricao';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data) || !Number.isFinite(Date.parse(dados.data)) || new Date(dados.data).toISOString().slice(0,10) !== dados.data || typeof dados.valor !== 'number' || !Number.isFinite(dados.valor) || typeof dados[texto] !== 'string' || (dados.criadoPor !== undefined && typeof dados.criadoPor !== 'string')) throw Error('Lançamento com campos obrigatórios inválidos: ' + nome);
      }
      return {id:item.id,dados};
    });
  }
  return resultado;
}
