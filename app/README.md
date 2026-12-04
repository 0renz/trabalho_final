# Semana Acadêmica — aplicação web

MVP para centralizar inscrição, presença e certificados de eventos acadêmicos.

**Status atual:** autenticação administrativa, criação/edição,
publicação/despublicação, listagem pública, inscrição pública com validação de
duplicidade, geração de código de certificado, listagem administrativa de
participantes, controle de presença, geração de certificado PDF e consulta
pública de autenticidade por código implementados.

## Stack

- Next.js 16 (App Router) + TypeScript
- Tailwind CSS
- SQLite local via libSQL (`@libsql/client`)
- Drizzle ORM + drizzle-kit
- `iron-session` para a sessão administrativa
- `pdf-lib` para geração de certificados em PDF
- Vitest
- Produção prevista: Vercel + Turso (SQLite gerenciado)

## Requisitos

- Node.js 22.13 ou superior (versão declarada em `package.json`; os scripts de
  banco usam `--env-file-if-exists`)
- npm

## Instalação e configuração local

```bash
cd app
npm install
cp .env.example .env.local
```

Edite `.env.local` e preencha as variáveis descritas abaixo. Depois, aplique as
migrations e, se quiser, carregue o evento fictício de desenvolvimento:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Acesse:

- aplicação: <http://localhost:3000>
- eventos publicados: <http://localhost:3000/eventos>
- detalhes e inscrição: <http://localhost:3000/eventos/1>
- login da coordenação: <http://localhost:3000/login>
- área administrativa: <http://localhost:3000/admin>
- health check do banco: <http://localhost:3000/api/health>

O arquivo `.env.local` não é versionado. Nunca commite senhas, tokens ou
credenciais.

## Variáveis de ambiente

| Variável | Obrigatória | Função | Valor local de exemplo |
| --- | --- | --- | --- |
| `DATABASE_URL` | Sim (há fallback local) | URL do banco libSQL/SQLite. Sem a variável, o código usa `file:local.db`; em produção use a URL do Turso. | `file:local.db` |
| `DATABASE_AUTH_TOKEN` | Apenas em banco remoto | Token de acesso do Turso. Deve ficar vazio no banco local. | vazio |
| `ADMIN_PASSWORD` | Sim | Senha única da coordenação, comparada no login. Não possui valor padrão. | valor forte, somente em `.env.local` |
| `SESSION_SECRET` | Sim | Segredo usado para selar o cookie de sessão. Precisa ter no mínimo 32 caracteres. | gerado localmente, somente em `.env.local` |
| `APP_URL` | Não (reservada) | URL pública da aplicação, reservada para links absolutos de verificação em etapas futuras. A autenticação, a RF10 e a RF11 atual não a utilizam. | `http://localhost:3000` |

As variáveis são lidas no servidor em tempo de execução. Elas não devem ser
prefixadas com `NEXT_PUBLIC_`.

### Gerar um `SESSION_SECRET`

Use um gerador criptográfico e mantenha o valor apenas em `.env.local` ou no
painel do ambiente de produção:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Trocar o `SESSION_SECRET` invalida todas as sessões existentes. O
`ADMIN_PASSWORD` deve ser forte e exclusivo deste aplicativo; não reutilize
senhas pessoais.

## Execução local

```bash
npm run dev
```

Para testar o build de produção localmente:

```bash
npm run build
npm start
```

O `npm start` exige que `npm run build` tenha sido executado antes.

## Autenticação

A autenticação é única para a coordenação: não há cadastro de usuários nem
perfis individuais no MVP.

### Fluxo

1. A coordenação acessa `/login` e informa a senha administrativa.
2. O formulário envia `POST /api/auth/login` com o campo `senha`.
3. Se a senha estiver correta, o servidor cria a sessão e define o cookie
   `admin_session`; a resposta redireciona para `/admin`.
4. O proxy valida a sessão antes de permitir o acesso a `/admin` e a suas
   subrotas.
5. O layout e as páginas de `/admin` validam a sessão novamente no servidor; as
   Server Actions de eventos também validam antes de gravar.
6. O logout envia `POST /api/auth/logout`, encerra a sessão e redireciona para
   `/login`.

### Rotas

| Rota | Método | Comportamento |
| --- | --- | --- |
| `/login` | GET | Página de login. Se a sessão já for válida, redireciona para `/admin`. |
| `/eventos` | GET | Listagem pública dos eventos com `publicado = true`. Não exige sessão. |
| `/eventos/[id]` | GET | Detalhes públicos e formulário de inscrição de um evento publicado. ID inválido, evento inexistente ou não publicado respondem com `404`. |
| `/api/auth/login` | POST | Autentica com o campo de formulário `senha`. Sucesso: `303` para `/admin`. Senha inválida ou corpo inválido: `303` para `/login?erro=1`. Falha de configuração: `303` para `/login?erro=2`. |
| `/api/auth/logout` | POST | Encerra a sessão e responde com `303` para `/login`. Também remove o cookie quando a configuração de sessão está indisponível. |
| `/admin` | GET | Área protegida com a lista de eventos. Sem sessão válida, redireciona para `/login`. |
| `/admin/eventos/novo` | GET | Formulário protegido de criação de evento. |
| `/admin/eventos/[id]/editar` | GET | Formulário protegido de edição. ID inválido ou inexistente responde com `404`. |

As respostas de erro do login são genéricas para não revelar se o problema foi
a senha ou a configuração interna.

### Cookie e sessão

- Nome do cookie: `admin_session`.
- Conteúdo selado/criptografado pelo `iron-session`; os dados não são legíveis
  pelo navegador.
- `HttpOnly`, `SameSite=Lax`, `Path=/`.
- `Secure` é habilitado quando `NODE_ENV=production`; em desenvolvimento local
  via HTTP o cookie não usa `Secure`.
- Duração da sessão: 8 horas. O `Max-Age` do cookie é definido um minuto antes
  do vencimento do selo.
- A sessão só é considerada válida quando contém a marca `autenticado: true`.
- Cookies adulterados, expirados ou selados com outro segredo são rejeitados e
  tratados como sessão ausente.

### Proxy e validação de sessão

O arquivo `src/proxy.ts` usa a convenção de Proxy do Next.js 16 (antigo
`middleware`) e cobre o matcher `/admin/:path*`.

- Com sessão válida, a requisição continua para a página.
- Sem cookie, com cookie inválido/expirado ou com configuração ausente, o proxy
  responde com `303` para `/login`.
- Ao redirecionar, query string e hash da URL original são descartados, evitando
  redirecionamentos para destinos externos (open redirect).
- A validação usa `obterSessaoAdminDoProxy`, que adapta o cookie do proxy para o
  `iron-session` por meio de `nextProxyCookies`.

A página `/admin` repete a validação com `exigirSessaoAdmin(await cookies())`.
Essa dupla verificação é intencional: o proxy faz a proteção preliminar e a
página não depende exclusivamente dele para autorizar o acesso.

### Falha fechada

`ADMIN_PASSWORD` ausente e `SESSION_SECRET` ausente ou com menos de 32
caracteres geram `ConfiguracaoAutenticacaoError`. Nesses casos:

- o login não autentica e retorna `/login?erro=2`;
- o proxy e a página administrativa redirecionam para `/login`;
- o logout ainda remove o cookie, quando possível.

### Limitações conhecidas da autenticação

- **Não há rate limiting nem bloqueio por tentativas no login.** Um atacante
  pode tentar senhas repetidamente; a proteção contra força bruta deve ser
  adicionada antes de um ambiente público de alto risco (por exemplo, na borda,
  no proxy ou no provedor de hospedagem).
- Não há usuários individuais, papéis ou trilha de auditoria; existe uma única
  senha compartilhada pela coordenação.
- Não há token CSRF explícito nos formulários. As rotas usam `POST` e o cookie
  usa `SameSite=Lax`; ainda assim, uma proteção CSRF dedicada pode ser
  necessária se o escopo crescer.
- A sessão é stateless: não há revogação individual no servidor. Trocar o
  `SESSION_SECRET` invalida todas as sessões; o logout remove o cookie do
  navegador atual.
- O cookie só recebe `Secure` em produção. Produção deve ser servida por HTTPS,
  caso contrário o navegador não enviará o cookie.
- O proxy não deve ser tratado como a única barreira de autorização; rotas
  futuras que executem ações administrativas devem validar a sessão no próprio
  servidor, como `/admin` já faz.

## Eventos (RF01 e RF02)

A coordenação pode listar, criar, editar, publicar e despublicar eventos pela
área administrativa.

- `/admin` lista os eventos em ordem de data de início, exibe o status de
  publicação e os links de edição e de participantes.
- `/admin/eventos/novo` cria um evento; `/admin/eventos/[id]/editar` carrega os
  dados atuais para edição.
- A validação fica em `src/lib/eventos.ts` e é repetida no servidor pelas Server
  Actions. Nome, datas, carga horária, local, responsável e descrição são
  obrigatórios; a data final não pode ser anterior à inicial; a carga horária
  deve ser inteira, entre 1 e 200.
- Após criar, editar, publicar ou despublicar, a listagem é revalidada e o
  usuário volta para `/admin` com uma mensagem de sucesso.
- A edição atualiza apenas os campos do evento, preservando `id`, `criadoEm`,
  `publicado` e as inscrições relacionadas.
- A publicação é alterada por Server Actions na listagem: eventos publicados
  exibem "Despublicar" e os não publicados exibem "Publicar"; o botão fica
  desabilitado durante o envio.
- Publicar/despublicar altera apenas `publicado`, preservando os demais campos
  e as inscrições. A operação é idempotente.
- Eventos criados ficam com `publicado = false` até a coordenação publicá-los.

## Listagem pública de eventos (RF03)

Visitantes podem consultar `/eventos` sem autenticação.

- A página é um Server Component dinâmico (`dynamic = "force-dynamic"`) e usa
  `listarEventosPublicados` em `src/lib/eventos.ts`.
- A consulta retorna apenas eventos com `publicado = true`, ordenados por data
  de início e, como desempate, por `id`.
- Cada evento exibe nome, data de início, data de término, carga horária, local
  e responsável.
- Sem eventos publicados, a página informa "Não há eventos disponíveis no
  momento." sem tratar a ausência como erro.
- A página pública não expõe links administrativos. O acesso a `/eventos` está
  na home e no layout protegido de `/admin`.
- Criar, editar, publicar e despublicar eventos revalidam `/admin` e `/eventos`.

## Inscrição pública de participantes (RF04)

Visitantes podem abrir `/eventos/[id]` a partir da listagem pública e se
inscrever sem autenticação.

- A página é um Server Component dinâmico (`dynamic = "force-dynamic"`) e só
  exibe eventos com `publicado = true`; ID inválido, evento inexistente ou não
  publicado respondem com `404`.
- O formulário coleta nome, e-mail e instituição opcional. Nome e e-mail são
  obrigatórios, e o e-mail precisa ter formato válido.
- A validação fica em `src/lib/inscricoes.ts` e é repetida no servidor pela
  Server Action.
- A Server Action recebe o ID do evento por `bind`, consulta novamente o evento
  no servidor e recusa a inscrição se ele não existir ou não estiver publicado.
  Não há confiança em dados do cliente para autorizar a inscrição.
- Após gravar, a ação redireciona para `/eventos/[id]?inscricao=sucesso` e a
  página exibe uma confirmação.
- A inscrição é criada com `presente = false`, `presente_em = null` e um
  `codigo_certificado` gerado no servidor pela RF06.
- O índice único de e-mail por evento permanece ativo; a validação específica de
  duplicidade é descrita na seção da RF05.

## Validação de inscrições e duplicidade (RF05)

A inscrição pública impede que o mesmo participante se inscreva duas vezes no
mesmo evento.

- Nome, e-mail e instituição são normalizados com `trim`; o e-mail também é
  convertido para minúsculas antes da validação e da gravação.
- Os limites são 150 caracteres para nome, 254 para e-mail e 150 para
  instituição; valores acima são recusados com erro no campo correspondente.
- A verificação `inscricaoJaExiste` compara `evento_id` e `lower(email)`, então
  variações de maiúsculas/minúsculas são tratadas como o mesmo e-mail.
- O mesmo e-mail continua permitido em eventos diferentes; e-mails diferentes
  são permitidos no mesmo evento.
- `criarInscricao` consulta a existência antes de inserir e também traduz o
  conflito de unicidade do SQLite para `InscricaoDuplicadaError`. Essa segunda
  barreira cobre a corrida entre a consulta e a inserção.
- A Server Action retorna o erro no campo `email` com a mensagem "Já existe uma
  inscrição com este e-mail para este evento." e não redireciona para a tela de
  sucesso.
- O formulário já exibe `errosCampo.email`; não foi necessária alteração
  estrutural na interface.
- O índice único `ux_inscricoes_evento_email`, já existente, permanece como
  garantia no banco. Nenhuma migration nova foi necessária.

## Geração de código de certificado (RF06)

Toda nova inscrição válida recebe um código de certificado no mesmo `INSERT`
que persiste os dados do participante.

- O formato é `CERT-` seguido de 32 caracteres hexadecimais maiúsculos, por
  exemplo `CERT-4F2A9C0D8E1B7A6C5D4E3F2A1B0C9D8E`.
- A geração usa `randomBytes` de `node:crypto` com 16 bytes, totalizando 128
  bits de aleatoriedade criptograficamente segura.
- O alfabeto hexadecimal não usa `I`, `O`, `L` ou `U`, reduzindo ambiguidade.
- O código não contém nome, e-mail, ID, timestamp ou qualquer dado pessoal e não
  segue sequência previsível.
- A geração ocorre exclusivamente no servidor. O formulário e a Server Action só
  enviam nome, e-mail e instituição; um campo `codigoCertificado` enviado pelo
  cliente é ignorado.
- O índice único global `inscricoes_codigo_certificado_unique` já existia nas
  migrations `0000` e `0001` e permanece como garantia final contra colisões.
  Nenhuma migration nova foi necessária.
- `criarInscricao` tenta até cinco códigos diferentes quando o banco rejeita uma
  colisão. Se o limite for atingido, lança
  `CodigoCertificadoIndisponivelError`, a Server Action retorna erro genérico e
  nenhum registro parcial é criado.
- A verificação de duplicidade de e-mail da RF05 continua antes da inserção e o
  conflito de e-mail continua sendo traduzido para `InscricaoDuplicadaError`.
- O código é gravado mesmo sem presença registrada; a presença é controlada pela
  RF09, a geração administrativa do PDF pela RF10 e a consulta pública pela RF11.
- O `local.db` inspecionado possui 0 inscrições e 0 registros sem código.
  Registros históricos com `codigo_certificado = NULL` são preservados e não são
  alterados automaticamente. Se existirem em produção, um preenchimento
  autorizado e idempotente deve gerar códigos apenas para esses registros,
  reutilizando o gerador e tratando colisões; nenhuma operação remota foi
  executada nesta etapa.

## Listagem administrativa de participantes (RF08)

A coordenação pode consultar as inscrições de um evento específico. A RF09
estende esta página com o controle de presença descrito na seção seguinte.

- Cada evento em `/admin` possui o link "Participantes", que abre
  `/admin/eventos/[id]/inscricoes`.
- A página é um Server Component dinâmico, exige sessão administrativa no
  layout, na própria página e no proxy, e valida o identificador antes de
  consultar. ID inválido ou evento inexistente respondem com `404`.
- A consulta `listarInscricoesPorEvento` em `src/lib/inscricoes.ts` filtra
  exclusivamente por `evento_id`, seleciona `id`, `nome`, `email`, `instituicao`,
  `presente`, `presente_em` e `criado_em` e ordena por `criado_em` e `id`. O
  código de certificado não é carregado nem exibido.
- A tabela apresenta nome, e-mail, instituição (ou "Não informada"), data de
  inscrição e, a partir da RF09, presença e ações. A página mostra o nome e o
  período do evento, o status de publicação, a quantidade total de participantes
  e um estado vazio quando não há inscrições.
- O link "Voltar para eventos" retorna para `/admin`.
- A RF08 não possui paginação, filtros, pesquisa, edição cadastral, exclusão ou
  exportação. A RF09 adiciona somente marcação e remoção de presença. A lista
  carrega todas as inscrições do evento; uma evolução futura pode adicionar
  paginação se o volume justificar.

## Controle de presença (RF09)

A coordenação pode marcar ou remover a presença de um participante na página
administrativa do evento.

- `presente` e `presente_em` já existiam no schema e nas migrations 0000/0001;
  a RF09 não gera nova migration. O check do banco garante que `presente_em` é
  nulo quando `presente = false` e obrigatório quando `presente = true`.
- `definirPresenca` em `src/lib/inscricoes.ts` atualiza `presente` e
  `presente_em` no mesmo `UPDATE`, filtrando por `id` **e** `evento_id`. Marcar
  grava a data/hora atual em ISO; remover grava `false` e `null`. A função
  retorna a inscrição atualizada ou `undefined` quando ela não pertence ao
  evento.
- As Server Actions `marcarPresenca` e `removerPresenca` são explícitas, não um
  toggle: cada botão envia a intenção escolhida. Ambas exigem sessão
  administrativa, validam os identificadores, revalidam
  `/admin/eventos/[id]/inscricoes` e redirecionam com feedback.
- A página exibe o status "Presente" ou "Não registrada", a data/hora da
  presença e os botões "Marcar presença"/"Remover presença" com
  `aria-label` específico por participante. Mensagens de sucesso e erro são
  apresentadas no topo.
- Erros de evento inválido redirecionam para `/admin?erro=evento-invalido`;
  erros de inscrição inválida, inexistente ou de persistência permanecem na
  página de participantes. O código de certificado continua oculto.
- A presença é registrada por evento, não por atividade/palestra, e não há
  marcação em lote, justificativa ou auditoria nesta etapa.

## Geração de certificados PDF (RF10)

A coordenação pode baixar o certificado de um participante com presença
registrada.

- A rota `GET /admin/eventos/[id]/inscricoes/[inscricaoId]/certificado` é um
  Route Handler dinâmico no runtime Node.js, coberto pelo proxy de `/admin`.
  Ela também exige a sessão administrativa diretamente.
- Os dois identificadores são validados. A consulta
  `buscarDadosCertificado` em `src/lib/certificados.ts` faz um único
  `INNER JOIN` entre `inscricoes` e `eventos`, filtrando simultaneamente por
  `eventos.id` e `inscricoes.id`. Inscrição inexistente ou de outro evento
  responde `404`.
- Participante sem presença responde `403`; inscrição presente sem código de
  certificado responde `409`; falhas de consulta ou geração respondem `500`.
  Nenhum desses casos altera a inscrição.
- O PDF é gerado sob demanda com `pdf-lib`, sem armazenamento e sem escrita no
  banco. A fonte `Helvetica` padrão preserva acentos portugueses; caracteres
  fora do conjunto suportado são substituídos por `?` apenas quando necessário.
- O documento A4 paisagem contém nome do participante, instituição (quando
  informada), nome do evento, período, carga horária, local, responsável, data
  da presença e o código `CERT-...`. E-mail, IDs internos e informações
  administrativas não são incluídos.
- O download usa `Content-Disposition: attachment`, com nome baseado nos IDs do
  evento e da inscrição, além de `Cache-Control: private, no-store`.
- A página de participantes calcula `certificadoDisponivel` somente quando
  `presente = true` e `codigo_certificado IS NOT NULL`. O link “Baixar
  certificado” aparece apenas nesse caso; o código continua oculto no HTML.
- O evento não precisa estar publicado para gerar o certificado: a presença já
  registrada é a condição de elegibilidade. A operação permanece restrita à
  coordenação.
- Não houve migration ou alteração de schema. Inscrições históricas sem código
  não recebem PDF e não têm código gerado automaticamente.

## Consulta pública de certificados (RF11)

Qualquer pessoa pode confirmar a autenticidade de um certificado pelo código
único, sem autenticação administrativa.

- A página `GET /certificados?codigo=...` é um Server Component dinâmico. Sem o
  parâmetro, exibe apenas o formulário; o formulário usa `method="get"` e
  funciona sem JavaScript.
- A entrada é normalizada com `trim()` e conversão para maiúsculas. Depois, é
  validada contra `PADRAO_CODIGO_CERTIFICADO` (`CERT-` + 32 hexadecimais).
  Códigos vazios ou fora do formato não consultam o banco.
- A consulta
  `buscarCertificadoPublicoPorCodigo` em `src/lib/certificados.ts` usa
  igualdade exata no índice único de `codigo_certificado` e exige
  `presente = true`. Não há `LIKE`, busca parcial ou listagem de códigos.
- Um resultado válido exibe “Certificado válido”, nome completo do
  participante, nome do evento, período, carga horária, confirmação de presença
  e o código consultado.
- Código inválido, inexistente ou associado a inscrição sem presença produz a
  mesma mensagem genérica. A página mantém o formulário e não usa a diferença
  para revelar a existência de um código.
- A consulta não seleciona nem exibe e-mail, instituição, IDs internos, dados
  administrativos ou status de publicação. Não há download público do PDF; a
  geração continua restrita à coordenação pela RF10.
- O evento não precisa estar publicado: a presença registrada é a condição de
  validade. A operação é somente leitura e não altera a inscrição.
- A página não lê cookies, não exige sessão e declara metadados
  `robots: { index: false, follow: false }`.
- Há links “Consultar certificado” na página inicial e no cabeçalho de
  `/eventos`.
- Não houve migration, alteração de schema ou nova dependência. `APP_URL`
  continua sem uso nesta etapa.

## Scripts

| Comando | Função |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm start` | Executa o build de produção |
| `npm run lint` | Análise estática com ESLint |
| `npm run typecheck` | Verificação de tipos com TypeScript |
| `npm test` | Testes automatizados (Vitest) |
| `npm run test:watch` | Testes em modo watch |
| `npm run db:generate` | Gera migration a partir do schema Drizzle |
| `npm run db:migrate` | Aplica migrations no banco configurado |
| `npm run db:seed` | Insere um evento fictício para desenvolvimento |

## Banco de dados

- Desenvolvimento: arquivo local `app/local.db`, ignorado pelo Git.
- Produção: banco libSQL/Turso configurado por `DATABASE_URL` e
  `DATABASE_AUTH_TOKEN` no ambiente de deploy.

As migrations ficam em `src/db/migrations/` e são versionadas. Os scripts
`db:migrate` e `db:seed` carregam automaticamente `.env.local` quando ele
existe. Para aplicar migrations em um banco remoto, preencha
`DATABASE_URL`/`DATABASE_AUTH_TOKEN` nesse arquivo e execute:

```bash
npm run db:migrate
```

Também é possível passar as variáveis apenas para o comando, sem criar o
arquivo:

```bash
DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." npm run db:migrate
```

Não execute `db:push` em produção. O fluxo é sempre gerar a migration,
revisá-la e aplicá-la.

## Testes

`npm test` executa a suíte do Vitest. Os testes de banco usam um SQLite
temporário e aplicam as migrations; os testes de autenticação usam um armazém
de cookies em memória e não precisam de banco.

A suíte cobre:

- configuração da sessão, cookie seguro em produção, segredo ausente/curto e
  senha ausente;
- comparação de senha com tamanhos diferentes;
- criação, leitura, expiração, adulteração e encerramento da sessão;
- login com sucesso, senha incorreta, corpo inválido e configuração ausente;
- logout com e sem configuração válida;
- proxy liberando sessão válida e bloqueando sessão ausente, adulterada,
  expirada ou sem configuração, inclusive na rota de participantes;
- redirecionamento sem preservar parâmetros de URL;
- proteção dupla da página `/admin`;
- link de participantes na listagem administrativa de eventos;
- validação de eventos obrigatórios, datas, carga horária e normalização;
- criação, listagem, leitura e edição de eventos em SQLite temporário;
- preservação de `id`, criação, publicação e inscrições ao editar;
- publicação e despublicação preservando os demais dados e inscrições;
- idempotência de publicações e despublicações repetidas;
- listagem pública retornando apenas eventos publicados, preservando os dados,
  ordenando por data de início e tratando a ausência de eventos;
- integração do RF02: publicar inclui o evento e despublicar o remove da
  listagem pública;
- página pública acessível sem autenticação, exibindo eventos publicados e sem
  links administrativos;
- ações de criação, edição e publicação exigindo sessão, tratamento de evento
  inexistente e falhas de persistência;
- validação de inscrições obrigatórias, normalização de textos, instituição
  opcional e rejeição de e-mail inválido;
- normalização de e-mail para minúsculas e limites de nome, e-mail e instituição;
- geração de código não vazio, com formato `CERT-` + 32 hexadecimais, códigos
  sucessivos diferentes e ausência de dados pessoais ou caracteres ambíguos;
- uso de `randomBytes` de `node:crypto` como fonte segura de aleatoriedade;
- criação de inscrição com código de certificado, `presente = false` e
  `presente_em = null`;
- associação de cada código à inscrição correta, com códigos distintos entre
  inscrições e entre eventos;
- colisão de código com nova tentativa, esgotamento controlado e ausência de
  registros parciais;
- preservação de inscrições existentes, permissão de código nulo após a
  migration 0001 e múltiplas inscrições históricas sem código;
- página individual exibindo dados do evento e formulário, confirmação de
  inscrição e `404` para evento não publicado ou ID inválido;
- listagem administrativa filtrando inscrições pelo evento, excluindo outros
  eventos, preservando os dados cadastrais, retornando lista vazia e ordenando
  por data de inscrição e identificador;
- página administrativa de participantes exigindo sessão, exibindo evento,
  dados, quantidade, estado vazio, status de publicação e link de retorno;
- página de participantes respondendo com `404` para ID inválido ou evento
  inexistente sem consultar inscrições de outro evento;
- marcação de presença com timestamp, remoção com `presente = false` e
  `presente_em = null`, preservação de outros eventos e retorno de `undefined`
  para inscrição inexistente;
- listagem refletindo a presença gravada;
- ações de presença exigindo sessão, rejeitando IDs inválidos, tratando
  inscrição inexistente, falha de persistência e sucesso com revalidação;
- página de participantes exibindo status, timestamp, botões e mensagens de
  sucesso/erro de presença;
- consulta de certificado pelo par evento + inscrição, com isolamento entre
  eventos, retorno de `undefined` para recurso inexistente e preservação do
  código e dos dados da inscrição;
- geração de PDF válido com acentos no nome e no local, preservação de
  caracteres suportados e substituição controlada de caracteres não suportados;
- rota de certificado exigindo sessão e respondendo `404`, `403`, `409`, `500`
  e `200` com os cabeçalhos de download seguro;
- link de certificado apenas para participante presente com código disponível,
  sem expor o código no HTML;
- proxy protegendo e liberando a rota aninhada de certificado;
- consulta pública por código com presença, normalização de entrada,
  isolamento de dados privados, evento não publicado e ausência de mutação;
- rejeição de códigos vazios, parciais ou fora do formato sem consultar o banco;
- página pública de consulta exibindo formulário GET, resultado válido,
  mensagem genérica para falhas e metadados `noindex`/`nofollow`;
- página pública sem cookies, sessão, links administrativos ou download de PDF;
- links “Consultar certificado” na home e na listagem pública de eventos;
- ação de inscrição recusando evento inválido, inexistente ou não publicado,
  gravando para evento publicado e tratando falhas de consulta e persistência;
- ação de inscrição retornando erro no campo e-mail quando há duplicidade;
- ação de inscrição ignorando código de certificado enviado pelo cliente;
- formulário público com campos obrigatórios, e-mail e instituição opcional;
- leitura de eventos e inscrições;
- unicidade de e-mail por evento sem diferenciar maiúsculas/minúsculas, sem
  gravar um segundo registro;
- consulta de duplicidade por evento e permissão do mesmo e-mail em eventos
  diferentes;
- permissão de e-mails diferentes no mesmo evento;
- unicidade global do código de certificado;
- consistência entre `presente` e `presente_em`;
- carga horária válida nos limites 1 e 200 e rejeição de 0/201.

## Modelo atual

- `eventos`: dados do evento, carga horária, publicação e responsável.
- `inscricoes`: dados do participante, presença e código do certificado.
  O e-mail é normalizado para minúsculas e único por evento. Cada nova inscrição
  recebe um código único gerado no servidor; inscrições históricas podem
  permanecer com `codigo_certificado = null`.

A presença é registrada por evento, não por atividade/palestra. Essa é uma
decisão de escopo do MVP.

## Decisões técnicas

- **Cache Components desabilitado:** o app é dinâmico por natureza (listas e
  presença sempre atuais). As páginas que consultam o banco ou a sessão devem
  declarar `export const dynamic = "force-dynamic"`. Isso evita as regras de
  `Suspense`/PPR e mantém o código compreensível.
- **PDF gerado sob demanda:** não há armazenamento de certificados; a
  elegibilidade é verificada no servidor em cada download. A RF10 usa
  `pdf-lib` em memória e uma consulta única por evento + inscrição.
- **Consulta pública sem login:** a RF11 usa o código como identificador de
  verificação, com igualdade exata, presença obrigatória e mensagem genérica
  para qualquer falha. Não há download público, listagem ou busca parcial.
- **Minimização de dados:** a consulta pública seleciona apenas nome do
  participante, dados do evento, carga horária e código. E-mail, instituição,
  IDs e informações administrativas permanecem fora da seleção.
- **Normalização do código:** a entrada é aparada e convertida para maiúsculas
  antes da validação, sem alterar o formato gerado pela RF06. A consulta usa o
  índice único existente.
- **Autenticação única da coordenação:** senha em variável de ambiente e
  cookie de sessão. Não haverá cadastro de usuários no MVP.
- **Proxy + validação na página e nas ações:** o proxy protege `/admin` antes da
  renderização; layout, páginas e Server Actions repetem a checagem no servidor.
- **Escrita de eventos com Server Actions:** validação Zod no servidor,
  persistência via Drizzle em `src/lib/eventos.ts` e revalidação de `/admin` e
  `/eventos`.
- **Edição sem efeitos colaterais:** a atualização não altera `id`, `criadoEm`,
  `publicado` nem as inscrições do evento.
- **Publicação como atualização pontual:** `definirPublicacaoEvento` altera
  apenas `publicado`; publicar e despublicar são idempotentes e revalidam
  `/admin` e `/eventos`.
- **Listagem pública dinâmica:** `/eventos` usa `force-dynamic` e consulta
  apenas eventos publicados, evitando cache estático de uma lista que muda com
  as ações administrativas.
- **Inscrição sem login:** a página individual e a Server Action não leem
  cookies. A ação reconsulta o evento e só grava se ele estiver publicado.
- **Participantes e presença:** a consulta administrativa filtra por
  `evento_id`, valida o evento antes de buscar as inscrições e não seleciona
  código de certificado. A quantidade exibida vem do tamanho da própria lista,
  sem consulta adicional. A presença é alterada por ações explícitas que
  atualizam `presente` e `presente_em` juntos e filtram por `id` + `evento_id`,
  impedindo alterações cruzadas entre eventos.
- **Código de certificado gerado na inscrição:** a migration 0001 tornou o campo
  nullable para preservar inscrições históricas. A RF06 gera `CERT-` + 32
  hexadecimais com `randomBytes` no servidor, tenta novamente em colisões e usa o
  índice único global como garantia final. Registros antigos sem código não são
  alterados.
- **Duplicidade em duas camadas:** a aplicação consulta `evento_id` +
  `lower(email)` antes de inserir e traduz conflitos de unicidade para
  `InscricaoDuplicadaError`; o índice único do banco cobre a corrida e preserva a
  garantia mesmo fora da Server Action.

## Configuração de produção (Vercel + Turso)

Plano principal: Vercel com Root Directory `app/` e Turso como banco.

1. Crie o banco no Turso e gere um token de acesso.
2. Configure no projeto da Vercel as variáveis `DATABASE_URL`,
   `DATABASE_AUTH_TOKEN`, `ADMIN_PASSWORD` e `SESSION_SECRET`. A RF11 não exige
   `APP_URL`; ela permanece reservada para links absolutos futuros. Use valores
   reais somente no painel do provedor, nunca no repositório.
3. Aplique as migrations no banco de produção com `npm run db:migrate` a partir
   de um ambiente confiável e com as credenciais corretas.
4. Publique com Root Directory `app/` e valide `/api/health`, `/login` e
   `/admin`. O acesso administrativo exige HTTPS para que o cookie `Secure` seja
   enviado.
5. Após um novo deploy, confirme a persistência dos dados e o health check.

O deploy não é executado automaticamente pelos scripts deste repositório.
Credenciais reais nunca devem ser gravadas em `.env.example`, no README ou em
qualquer arquivo versionado. Use `.env.local` (ignorado) ou o painel da Vercel.

## Riscos e pendências conhecidas

- `npm audit` registra cinco vulnerabilidades em dependências de
  desenvolvimento: uma crítica em `cross-spawn` e quatro moderadas em `esbuild`,
  transitivas do `drizzle-kit`. Elas não afetam o runtime
  (`npm audit --omit=dev` não encontra vulnerabilidades) e não foram corrigidas
  com `--force` para evitar quebra/downgrade.
- O deploy deve ser validado manualmente nos provedores; o repositório não
  contém credenciais nem automação de publicação.
- Pendente de implementação: exclusão de eventos.
- A listagem administrativa de participantes não possui paginação nem filtros;
  com muitos inscritos, isso pode exigir evolução de interface e consulta.
- Inscrições históricas com `codigo_certificado = NULL` não são preenchidas
  automaticamente. Se existirem em produção, um backfill autorizado e idempotente
  deve ser executado antes de exigir código em todas as consultas públicas.
  Enquanto isso, a RF10 responde `409` para participantes presentes sem código.
- O certificado usa as fontes padrão do `pdf-lib` (WinAnsi/Helvetica). Acentos
  portugueses são preservados, mas caracteres fora dessa cobertura são gravados
  como `?`; não há incorporação de fonte Unicode nesta etapa.
- O layout do PDF é uma página única com quebra de linha e fluxo vertical.
  Combinações extremas de nome, evento, local e responsável podem se aproximar
  ou ultrapassar a margem inferior; não há paginação nem ajuste dinâmico de
  fonte.
- A data/hora da presença é exibida em UTC na página e no PDF, mantendo o
  comportamento da RF09. Não há configuração de fuso horário por evento.
- A migration 0001 altera a nulabilidade de `codigo_certificado`; ela deve ser
  aplicada no banco de produção antes de usar a inscrição pública em ambiente
  remoto.
- A consulta pública não possui rate limiting próprio. Os códigos têm 128 bits
  de entropia e não há listagem pública, mas proteções contra automação em larga
  escala devem ser aplicadas no nível da plataforma se houver abuso.
- O código consultado aparece na query string e pode ficar no histórico do
  navegador e em logs de acesso. Ele é um identificador de verificação, não uma
  credencial administrativa.
- Quando o código é conhecido, a consulta pública revela o nome completo do
  participante como informação necessária para confirmar a titularidade.
  E-mail, instituição e IDs internos permanecem privados.
- A RF11 não oferece download público do PDF; a emissão continua restrita à
  coordenação pela RF10.
- A autenticação ainda não possui rate limiting, contas individuais, auditoria
  ou proteção CSRF explícita.
