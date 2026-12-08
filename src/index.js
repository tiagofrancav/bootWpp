import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import config from './config.js';
import logger from './logger.js';
import askChatGPT, { isChatGPTConfigured } from './chatgpt.js';
import { matchKeyword } from './keywords.js';

const cleanExitHandlers = new Set();
const HISTORY_TTL_MS = 15 * 60 * 1_000;
const MAX_HISTORY_CHATS = 250;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_MESSAGE_LENGTH = 2_000;
const conversations = new Map();
const pendingMessages = new Map();

function registerCleanExit(callback) {
  cleanExitHandlers.add(callback);
}

async function shutdown() {
  logger.info('Encerrando bot...');
  for (const handler of cleanExitHandlers) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await handler();
    } catch (error) {
      logger.error({ err: error }, 'Erro ao finalizar handler.');
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function extractMessageText(message) {
  if (!message) return null;

  const msg = message.message;

  const textMessage =
    msg?.conversation ??
    msg?.extendedTextMessage?.text ??
    msg?.imageMessage?.caption ??
    msg?.videoMessage?.caption ??
    msg?.buttonsResponseMessage?.selectedButtonId ??
    msg?.listResponseMessage?.singleSelectReply?.selectedRowId ??
    msg?.templateButtonReplyMessage?.selectedId ??
    msg?.documentMessage?.caption;

  return textMessage ?? null;
}

const normalizeForMatch = value =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const buildContext = (text, keywordMatch, message) => {
  const remoteJid = message.key.remoteJid;
  const isGroup = remoteJid?.endsWith('@g.us');

  const normalizedText = normalizeForMatch(text);
  const keywordIndex = keywordMatch.index ?? normalizedText.indexOf(keywordMatch.keyword);

  const matchedTextLength = keywordMatch.matchedText
    ? keywordMatch.matchedText.length
    : keywordMatch.keyword.length;

  let payload = text;
  if (keywordMatch.match === 'startsWith' && keywordIndex === 0) {
    payload = text.slice(matchedTextLength).replace(/^\s*[:,]\s*/, '').trim();
  }

  return {
    text,
    remoteJid,
    isGroup,
    keyword: keywordMatch.keyword,
    keywordIndex,
    normalizedText,
    matchedText: keywordMatch.matchedText,
    payload,
    message
  };
};

async function updatePresence(sock, remoteJid, presence) {
  try {
    await sock.sendPresenceUpdate(presence, remoteJid);
  } catch (error) {
    logger.debug({ err: error }, 'Falha ao atualizar a indicação de digitação.');
  }
}

async function replyWithGPT(sock, remoteJid, text, prompt) {
  const conversation = conversations.get(remoteJid);
  const history = conversation && Date.now() - conversation.updatedAt < HISTORY_TTL_MS
    ? conversation.messages
    : [];

  await updatePresence(sock, remoteJid, 'composing');
  try {
    const reply = await askChatGPT(prompt, { history });
    await sock.sendMessage(remoteJid, { text: reply });

    const messages = [
      ...history,
      { role: 'user', content: text.slice(0, MAX_HISTORY_MESSAGE_LENGTH) },
      { role: 'assistant', content: reply.slice(0, MAX_HISTORY_MESSAGE_LENGTH) }
    ].slice(-MAX_HISTORY_MESSAGES);

    conversations.delete(remoteJid);
    conversations.set(remoteJid, { messages, updatedAt: Date.now() });
    if (conversations.size > MAX_HISTORY_CHATS) {
      conversations.delete(conversations.keys().next().value);
    }
  } finally {
    await updatePresence(sock, remoteJid, 'paused');
  }
}

async function handleMessage(sock, remoteJid, text, message) {
  const keywordMatch = matchKeyword(text);
  const useGPT =
    !keywordMatch ||
    keywordMatch.responseType === 'gpt' ||
    (keywordMatch.id === 'greeting' && isChatGPTConfigured);

  try {
    if (useGPT) {
      if (!isChatGPTConfigured) {
        await sock.sendMessage(remoteJid, {
          text: 'A conversa por IA está indisponível no momento. Envie *menu* para ver os comandos.'
        });
        return;
      }

      const context = keywordMatch && buildContext(text, keywordMatch, message);
      const prompt = typeof keywordMatch?.prompt === 'function'
        ? await keywordMatch.prompt(text, context)
        : keywordMatch?.prompt ?? text;

      if (prompt) {
        await replyWithGPT(sock, remoteJid, text, prompt);
      }
      return;
    }

    const context = buildContext(text, keywordMatch, message);
    let reply = typeof keywordMatch.response === 'function'
      ? await keywordMatch.response(context)
      : keywordMatch.response;

    if (keywordMatch.responseType === 'random' && Array.isArray(reply)) {
      const options = reply.filter(Boolean);
      reply = options[Math.floor(Math.random() * options.length)];
    }

    if (typeof reply === 'string' && reply) {
      await sock.sendMessage(remoteJid, { text: reply });
    }
  } catch (error) {
    logger.error({ err: error }, 'Falha ao processar mensagem.');
    try {
      await sock.sendMessage(remoteJid, {
        text: 'Tive um problema ao responder. Pode tentar de novo daqui a pouco?'
      });
    } catch (sendError) {
      logger.error({ err: sendError }, 'Falha ao enviar mensagem de erro.');
    }
  }
}

function queueMessage(sock, message) {
  const remoteJid = message?.key?.remoteJid;
  if (message?.key?.fromMe || !/@(?:s\.whatsapp\.net|lid)$/.test(remoteJid ?? '')) {
    return;
  }

  const text = extractMessageText(message)?.trim();
  if (!text) return;

  const pending = pendingMessages.get(remoteJid) ?? Promise.resolve();
  const next = pending.then(() => handleMessage(sock, remoteJid, text, message)).finally(() => {
    if (pendingMessages.get(remoteJid) === next) {
      pendingMessages.delete(remoteJid);
    }
  });

  pendingMessages.set(remoteJid, next);
  return next;
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionFolder);

  registerCleanExit(async () => {
    logger.info('Salvando credenciais antes de sair.');
    await saveCreds();
  });

  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    printQRInTerminal: true,
    version,
    auth: state,
    logger
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async update => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      logger.info('QR code gerado. Escaneie com o WhatsApp para conectar.');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      if (shouldReconnect) {
        logger.warn({ statusCode }, 'Conexao fechada. Tentando reconectar...');
        setTimeout(startBot, 5_000);
      } else {
        logger.error(
          { statusCode },
          'Conexao encerrada. Remova a pasta de sessao e reinicie o bot para gerar um novo QR code.'
        );
      }
    } else if (connection === 'open') {
      logger.info('Bot conectado ao WhatsApp');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    await Promise.all(messages.map(message => queueMessage(sock, message)));
  });
}

startBot().catch(error => {
  logger.error({ err: error }, 'Erro ao iniciar o bot');
  process.exit(1);
});
