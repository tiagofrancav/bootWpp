# IAgo para WhatsApp

O IAgo responde a comandos com mensagens programadas e guarda recados, lembretes, pedidos e links por conversa. Ele usa o Baileys para conectar ao WhatsApp e funciona sem chave de API.

## Como ligar

1. Abra um terminal na pasta do projeto e execute `npm ci`.
2. Execute `npm start`. No PowerShell, você também pode usar `npm.cmd ci` e `npm.cmd start`.
3. Se aparecer um QR code, use **Aparelhos conectados** no WhatsApp para escaneá-lo.
4. Para pausar o bot, pressione **Ctrl + C** no terminal.

O IAgo atende mensagens privadas enquanto o processo está ligado e conectado. Quando chega uma mensagem sem comando reconhecido, ele explica como deixar um recado e como abrir o menu. Essa orientação sai no máximo uma vez a cada cinco minutos por conversa, com o registro mantido em memória.

## Comandos

| Comando | O que faz |
|---|---|
| `oi`, `bom dia` | Apresenta o IAgo. |
| `menu`, `ajuda` | Mostra os comandos. |
| `status` | Confirma que o IAgo está ativo. |
| `recado {texto}` | Guarda um recado na conversa. |
| `lembrete {texto}` | Guarda um lembrete para consulta. |
| `favor {texto}` | Guarda um pedido. |
| `link {texto}` | Guarda um link ou uma referência. |
| `lista` | Mostra os itens da conversa. |
| `limpar lista` | Apaga os itens daquela conversa. |
| `falar com tiago` | Orienta a deixar um recado. |
| `piada`, `motivação` | Escolhe uma mensagem de uma lista programada. |

Os lembretes são itens salvos, sem notificações agendadas. O bot guarda os itens em `data/notes.json`.

## Configuração opcional

Copie `.env.example` para `.env` se quiser mudar o nível de log ou a pasta de sessão. O padrão é salvar a sessão localmente em `./.whatsapp-session`. Para vincular outra sessão, pare o bot, desconecte a anterior no WhatsApp e configure uma pasta local vazia em `SESSION_FOLDER` antes de iniciar.

Edite `src/keywords.js` para configurar os comandos. Cada entrada indica as palavras em `keywords`, o modo de comparação em `match` (`exact`, `startsWith` ou `includes`) e o tipo de resposta em `responseType` (`static` ou `random`). Rode `npm run dev` para recarregar o bot ao alterar arquivos em `src`.
