# Bot WhatsApp com Baileys e ChatGPT

Projeto base em Node.js que cria um bot para WhatsApp usando a biblioteca [Baileys](https://github.com/WhiskeySockets/Baileys). O bot suporta:

- autenticacao via QR code;
- respostas prontas a palavras-chave (IAgo se apresenta como assistente);
- conversa por texto com GPT em chats privados, com contexto recente por contato;
- configuracao simples via arquivo `.env`.

> **Aviso**: Este projeto nao instala dependencias automaticamente. Verifique se voce tem Node.js 18+ e npm instalados.

## Como usar

1. Clone ou copie este projeto para sua maquina.
2. Duplique o arquivo `.env.example` e renomeie para `.env`.
3. Substitua `OPENAI_API_KEY` pela sua chave da OpenAI.
4. Instale as dependencias com `npm install`.
5. Inicie o bot com `npm start` (ou `npm run dev` para recarregar automaticamente via nodemon).
6. No primeiro acesso, escaneie o QR code exibido no terminal com o aplicativo WhatsApp.

## Estrutura

- `src/index.js`: ponto de entrada do bot e gerenciamento da sessao Baileys.
- `src/chatgpt.js`: cliente OpenAI e funcao utilitaria para solicitar respostas ao modelo.
- `src/keywords.js`: lista e regras das palavras-chave com respostas estaticas ou dinamicas (IAgo).
- `src/config.js`: leitura de variaveis ambiente e valores default.
- `src/logger.js`: logger com Pino.
- `.env.example`: modelo de configuracao.

Os dados de autenticação do WhatsApp ficam, por padrão, em `./.whatsapp-session`. Para gerar outro QR code, pare o bot, desconecte o dispositivo antigo no WhatsApp e indique uma pasta local vazia em `SESSION_FOLDER`. Inicie o bot e escaneie o QR em **Aparelhos conectados** → **Conectar um aparelho**.

## Comandos padrao do IAgo

Converse normalmente com o IAgo. Com a chave da OpenAI configurada, envie, por exemplo, `Oi, me ajuda a escrever uma mensagem curta?` e depois `Pode deixar mais informal?`. O GPT recebe até três trocas anteriores do mesmo chat. O bot usa esse contexto por até 15 minutos de inatividade e o mantém apenas na memória do processo. Mensagens de grupo ficam fora desse atendimento.

| Palavra/Comando      | Tipo      | Acao do assistente                                                                 |
|----------------------|-----------|-------------------------------------------------------------------------------------|
| `oi`, `bom dia` etc. | GPT ou Static | Responde à saudação. Usa uma apresentação pronta se a chave da OpenAI estiver ausente. |
| `menu` ou `ajuda`    | Static    | Lista os principais atalhos e orientacoes.                                        |
| `status`             | Static    | Informa situacao do IAgo e horario da ultima atualizacao.                          |
| `agendar`            | Static    | Coleta dia/horario e registra pedido de reuniao.                                   |
| `urgente`            | Static    | Responde com humor, acalma e lembra que o Tiago atende por ordem de chegada.      |
| `piada`              | Random    | Envia uma piada aleatoria para descontrair.                                        |
| `motivacao`          | Random    | Entrega mensagens motivacionais variadas.                                         |
| `falar com tiago`    | Static    | Registra pedido para atendimento humano direto com o Tiago.                        |
| `gpt {pergunta}`     | GPT       | Faz o IAgo responder via ChatGPT mantendo o tom do assistente.                     |
| Mensagens comuns     | GPT       | Responde ao texto e usa o contexto recente do chat.                                 |
| `news`               | GPT       | Compartilha uma curiosidade de tecnologia em português.                             |

## Configurando palavras-chave

Edite `src/keywords.js` para personalizar os gatilhos. Cada entrada aceita:

- `keywords`: array de palavras ou trechos a monitorar;
- `match`: estrategia de comparacao (`exact`, `startsWith` ou `includes`);
- `responseType`: `static` (texto pronto ou funcao), `random` (escolhe opcao aleatoria) ou `gpt` (usa ChatGPT);
- `response`: string ou funcao async para respostas fixas;
- `prompt`: string ou funcao que monta o prompt enviado ao ChatGPT.

Exemplo de resposta estatica rapida:

```js
{
  keywords: ['horario'],
  match: 'includes',
  responseType: 'static',
  response: 'Nosso horario de atendimento e de 09h as 18h.'
}
```

Exemplo com respostas aleatorias:

```js
{
  keywords: ['piada'],
  match: 'includes',
  responseType: 'random',
  response: [
    'Porque o computador foi ao medico? Estava com um virus.',
    'Minha produtividade ta igual senha errada: nao conecta.'
  ]
}
```

Exemplo acionando a IA com o prefixo `gpt`:

```js
{
  keywords: ['gpt'],
  match: 'startsWith',
  responseType: 'gpt',
  prompt: (message, context) => {
    const pergunta = context.payload || 'Me de uma dica rapida.';
    return `Voce e IAgo, assistente virtual do Tiago. Responda em portugues e mantenha o tom acolhedor: "${pergunta}".`;
  }
}
```

## Variaveis de ambiente

| Nome            | Obrigatorio | Descricao                                                            |
|-----------------|-------------|----------------------------------------------------------------------|
| `OPENAI_API_KEY`| Sim         | Chave da API OpenAI para usar o ChatGPT.                             |
| `OPENAI_MODEL`  | Nao         | Modelo desejado (padrao `gpt-4o-mini`).                             |
| `SYSTEM_PROMPT` | Nao         | Prompt de sistema aplicado a todas as conversas (padrao usa IAgo).   |
| `SESSION_FOLDER`| Nao         | Caminho da pasta onde a sessao do WhatsApp sera armazenada.          |
| `LOG_LEVEL`     | Nao         | Nivel de log do Pino (padrao `info`).                                |

## Desenvolvimento

- Execute `npm run dev` para rodar com `nodemon`.
- Pressione `Ctrl + C` para finalizar o bot com seguranca.
- Para reiniciar uma sessao, exclua o conteudo da pasta definida em `SESSION_FOLDER`.

## Possiveis evolucoes

- Persistir conversas em banco de dados.
- Adicionar comandos administrativos para grupos.
- Integrar com webhooks ou filas para back-end externos.
