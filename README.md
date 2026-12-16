# Controle Financeiro

## Revisão: senhas na tela Usuários

- Em **Usuários > Novo usuário**, o botão de olho mostra ou oculta a senha provisória digitada.
- Na lista de usuários, **Redefinir senha > Enviar link** solicita ao Firebase um e-mail para o usuário escolher uma nova senha. Cancelar não envia a solicitação.
- As senhas existentes não são exibidas nem gravadas no Firestore. A redefinição usa o fluxo oficial do Firebase Authentication.
- Para conferir, entre como administrador, teste o olho no cadastro e solicite a redefinição para uma conta de teste sua. Confira o e-mail (inclusive spam), abra o link, escolha a senha e teste o login com ela.
- O envio real depende do Firebase Authentication e de sua configuração de e-mails. Os testes locais simulam o envio para não disparar mensagens reais.

Esta pasta foi extraída de um ZIP e não inclui a pasta `.git`. Para atualizar um repositório existente, copie os arquivos alterados para a sua cópia Git antes de preparar commit ou push.

Sistema de gestão financeira full stack, feito com **HTML5, CSS3 e JavaScript puro (Vanilla JS)**, usando **Firebase** (Authentication + Firestore) como backend e pronto para deploy na **Vercel**. Sem frameworks, sem bibliotecas pesadas.

Duas planilhas independentes ("mini Excel" online):
- **Fazenda Boa Vista** — Data | Produto/Serviço | Valor
- **Lacerda** — Data | Descrição | Valor

Cada uma com: adicionar, editar, excluir, pesquisar, ordenar, paginação, total geral automático, importação e exportação de Excel/CSV, tudo em tempo real (`onSnapshot`).

---

## 1. Criar o projeto no Firebase

1. Acesse [console.firebase.google.com](https://console.firebase.google.com/) e crie um novo projeto (gratuito, plano Spark).
2. Vá em **Build > Authentication > Sign-in method** e ative o provedor **E-mail/senha**.
3. Vá em **Build > Firestore Database** e clique em **Criar banco de dados** (modo produção).
4. Em **Regras**, cole o conteúdo do arquivo `firestore.rules` deste projeto e publique.
5. Em **Configurações do projeto > Geral**, role até "Seus aplicativos", clique no ícone `</>` (Web), registre o app e copie o objeto `firebaseConfig`.
6. Cole essas credenciais em `js/firebase/firebase.js`, substituindo os valores `"SUA_API_KEY"`, `"SEU_PROJETO"`, etc.

> Firebase Hosting **não** é utilizado neste projeto — o deploy é feito na Vercel.

---

## 2. Criar o primeiro usuário ADM

Como o cadastro de novos usuários dentro do sistema só pode ser feito por um ADM, o primeiro usuário precisa ser criado manualmente:

1. No **Console do Firebase > Authentication > Users**, clique em "Adicionar usuário" e crie um e-mail/senha.
2. Copie o **UID** gerado para esse usuário.
3. No **Firestore Database**, crie manualmente a coleção `users` com um documento cujo **ID do documento seja esse UID**, com os campos:
   ```
   nome: "Seu Nome"
   email: "seuemail@exemplo.com"
   cargo: "adm"
   criadoEm: (timestamp atual)
   ```
4. Pronto — esse usuário já pode logar no sistema como Administrador e cadastrar os demais usuários pela tela **Usuários**.

---

## 3. Rodar localmente

Como o projeto usa módulos ES (`import`/`export`), ele precisa ser servido por um servidor HTTP (não abra o `index.html` direto com `file://`).

Qualquer servidor estático funciona, por exemplo:

```bash
npx serve .
# ou
python -m http.server 8080
```

Depois acesse `http://localhost:8080/pages/login.html`.

---

## 4. Deploy na Vercel (gratuito)

1. Crie uma conta em [vercel.com](https://vercel.com/) (pode usar login do GitHub).
2. Suba este projeto para um repositório no GitHub.
3. Na Vercel, clique em **Add New > Project**, importe o repositório.
4. Como é um site estático (sem build), deixe o **Framework Preset** como "Other" e o **Build Command**/**Output Directory** em branco.
5. Clique em **Deploy**. O `vercel.json` já está configurado para servir os arquivos estáticos corretamente.

---

## 5. Estrutura do projeto

```
ControleFinanceiro/
├── assets/              -> ícones, logo, imagens
├── css/                 -> estilos (global, login, dashboard, modal, sidebar, table, responsive)
├── js/
│   ├── firebase/         -> firebase.js, auth.js, firestore.js
│   ├── modules/          -> login.js, dashboard.js, fazenda.js, lacerda.js, excel.js, import.js, export.js, users.js
│   ├── services/         -> calculations.js, ui.js, sheetFactory.js (motor do mini Excel, reaproveitado por fazenda/lacerda)
│   ├── utils/             -> format.js, validation.js
│   └── app.js             -> ponto de entrada do dashboard (SPA por hash)
├── pages/                -> login.html
├── index.html             -> dashboard principal (exige login)
├── firebase.json / firestore.rules / firestore.indexes.json
├── vercel.json
└── README.md
```

---

## 6. Cargos de usuário

- **ADM**: acesso total — visualiza, edita e exclui qualquer registro, cadastra usuários, altera cargos, importa/exporta planilhas.
- **USER**: visualiza tudo, adiciona registros, só edita/exclui os próprios registros; não pode gerenciar usuários nem cargos.

As regras de segurança do Firestore (`firestore.rules`) aplicam essas mesmas restrições no backend, então mesmo alterando o código do front-end um usuário comum não consegue burlar as permissões.

## Backup

A tela Backup (administrador) exporta as três planilhas, perfis e auditoria do servidor para JSON. Exige conexão; se qualquer coleção falhar, nenhum arquivo parcial é gerado. Datas e identificadores são preservados. As coleções são lidas sequencialmente: prefira gerar a cópia sem outros usuários alterando dados naquele momento.

A recuperação aceita arquivos deste formato e projeto, de até 20 MB. Valida todo o arquivo antes de gravar e recupera apenas lançamentos ausentes, em transações individuais. Não substitui lançamentos existentes, não apaga dados e não restaura perfis, auditoria ou contas do Firebase Authentication. Em caso de falha, o progresso parcial é informado; repetir o arquivo preserva os documentos já recuperados. Não é um backup completo da infraestrutura Firebase ou das contas/senhas.

Para conferir, use um ambiente de teste: baixe o JSON, recupere-o sem apagar registros (todos devem ser preservados), remova um lançamento de teste e recupere novamente (somente ele deve voltar). Teste também um JSON inválido e conexão indisponível. Não exclua dados reais para testar.

## Backup e Restauração — formato 2

Acesse **Configurações > Backup e Restauração** como administrador. Esta implementação substitui o backup simples anterior.

### Antes de usar

1. Publique `firestore.rules` no Console do Firebase > Firestore Database > Regras. Enviar ao GitHub não publica regras do banco. Alternativamente, com Firebase CLI já configurado: `firebase deploy --only firestore:rules --project controle-financeiro-2e6f6`.
2. Valide em um projeto Firebase separado de testes, com administrador e dados descartáveis. Não teste exclusões na produção.
3. O primeiro administrador continua sendo criado manualmente pelo Console. Novos perfis agora só podem ser criados por administrador. O cadastro usa uma instância temporária de autenticação para não trocar a sessão de quem administra.

### Escopo e segurança

- Backup completo ou personalizado: Fazenda Boa Vista, Lacerda, Valentina e auditoria. Contas, perfis de acesso, senhas, tokens e configurações secretas não são exportados. Auditoria é somente exportável por ser imutável.
- Histórico em `backupHistorico`, preferências por administrador em `backupPreferencias` e trava temporária em `backupControle`. São metadados administrativos protegidos pelas regras, sem arquivos na nuvem.
- Formato 2 com SHA-256 sobre o conteúdo JSON canônico sem o campo `integridade`. Objetos têm chaves ordenadas; arrays preservam ordem. O hash detecta corrupção, não é uma assinatura contra alguém que consegue recalculá-lo. Use somente arquivos de origem confiável.
- Timestamp (nanossegundos), GeoPoint, Bytes e referências às coleções existentes preservam seus tipos. Campos potencialmente secretos bloqueiam a exportação em vez de vazar dados. Outros tipos ou referências não suportados são rejeitados.
- As leituras são paginadas de 200 em 200. A interface não inventa porcentagens durante o levantamento de registros; usa progresso indeterminado até conhecer o total. O limite de arquivo é 20 MB, incluindo a formatação JSON. Leituras e escritas consomem as quotas gratuitas normais.

### Recuperação e substituição

O arquivo é integralmente validado antes da prévia. Versões antigas sem SHA-256 são rejeitadas explicitamente; gere uma nova cópia versão 2. É possível selecionar as planilhas que serão restauradas.

Mesclar preserva os IDs existentes, a menos que o administrador marque explicitamente a autorização de atualização. Substituir cria um plano com criações, atualizações e exclusões apenas nas planilhas selecionadas, gera backup preventivo validado, solicita confirmação do download, a palavra RESTAURAR e a senha administrativa.

Cada escrita usa uma transação com conferência do estado lido na prévia e é seguida de leitura do servidor para conferir o resultado. A trava evita restaurações concorrentes por esta funcionalidade. Mudanças normais nas planilhas continuam possíveis: se um documento planejado tiver sido alterado, a operação é interrompida. Documentos criados por terceiros depois do plano não são excluídos. Prefira uma janela sem edição concorrente.

Não há atomicidade global ou snapshot consistente entre coleções. Em falha parcial, o relatório informa etapa, quantidade aplicada e pendências. Baixe o relatório, analise o estado atual e gere um novo plano com o mesmo arquivo para retomar. Para desfazer uma substituição parcial, utilize o arquivo preventivo e gere um novo plano de substituição. Não há rollback automático. Não feche a aba durante a execução. Uma aba encerrada pode deixar o histórico em andamento; a trava expira em dois minutos.

O navegador confirma que o download foi solicitado, não consegue garantir que o usuário guardou o arquivo em disco. Por isso a substituição exige confirmação manual de que o arquivo preventivo foi localizado. O backup preventivo precisa terminar, inclusive registrar o histórico, antes da substituição.

Os lembretes de 7/15/30 dias aparecem ao acessar o painel administrativo, com preferência salva por administrador. Não há tarefas automáticas de servidor, Storage, Functions ou exigência de Blaze.

### Validação realizada e pendente

Execute `node tests/backup.cjs` na raiz do repositório. Os testes usam banco em memória e dublês do SDK, sem acesso à produção. Cobrem preservação de tipos, hash corrompido, origem incompatível, campos sensíveis, conflitos, mesclagem, substituição, coleções vazias, paginação de 1.001 registros, falha de rede, permissão, histórico e preferências. Sintaxe JavaScript e alterações foram verificadas. A interface foi exercitada em Chrome com serviços isolados, em 1440, 768 e 390 pixels, incluindo seleção de categorias e fluxo de geração sem dados reais.

Pendente antes de liberar uso real: testes das regras em Firebase Emulator ou projeto de teste, round-trip com SDK real, download e conferência do preventivo, reautenticação real, retomada após falha parcial e atualização das planilhas via onSnapshot. O ambiente atual não tem Java para executar o Firestore Emulator. Não foi realizada nenhuma operação destrutiva no banco real nem publicação de regras. As telas existentes mantêm seus ouvintes em tempo real; ao navegar para uma planilha, os dados são consultados novamente.

### Exportação Excel preenchida

Em Backup e Restauração, o botão **Exportar Excel com dados** usa as categorias selecionadas e lê todos os registros do servidor, com paginação, independentemente dos filtros das telas. Cada categoria tem sua aba e há uma aba Resumo com contagens e totais. Valores financeiros são células numéricas com formato monetário; datas financeiras são exibidas em dia/mês/ano, IDs e campos adicionais são incluídos. Categorias realmente vazias têm cabeçalhos, sem registros inventados. Campos acima de 32.767 caracteres ou volumes acima do limite do Excel interrompem a exportação com mensagem, sem truncamento silencioso. Utilize JSON para restauração e para preservar tipos nativos integralmente.

Teste adicional: arquivo XLSX gerado e reaberto com a mesma biblioteca do projeto; conferidos registros, valores decimais, zero, datas, IDs, texto começando por sinal de igual (sem fórmula), aba vazia e total do resumo. O teste não consultou o banco real.

Correção do download Excel: exportação independente do backup JSON, limite de espera de 30 segundos por consulta, identificação da categoria em leitura e link manual para repetir o download se o navegador bloquear o clique automático. A leitura continua buscando todas as páginas, sem substituir dados por planilhas vazias em caso de falha. Erros sobre canais de mensagens de extensões do navegador não identificam, sozinhos, uma falha do Firestore.

### Relatórios em PDF

O botão **Baixar PDF** gera um relatório A4 em paisagem. No painel, considera o período selecionado. Nas planilhas, considera todos os registros filtrados, na ordem da tela, inclusive os de outras páginas. Em Backup e Restauração, consulta as categorias selecionadas no servidor, sem os filtros das planilhas. Cada categoria começa em uma nova página. O PDF é para consulta e inclui os comprovantes em JPEG ou PNG ao final, com até seis fotos por página. O código entre colchetes na descrição identifica o lançamento de cada foto. Imagens ilegíveis são sinalizadas no PDF. Os metadados completos ficam no JSON. Use JSON para restauração.

O navegador carrega pdf-lib 1.17.1 do jsDelivr sob demanda e monta o documento localmente. Para testar com Node 22.12 ou posterior, disponibilize pdf-lib 1.17.1 no ambiente de teste e execute `node tests/pdf.cjs`.
