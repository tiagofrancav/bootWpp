import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import config from './config.js';
import logger from './logger.js';
import { matchKeyword } from './keywords.js';

const cleanExitHandlers = new Set();
const GUIDANCE_INTERVAL_MS = 5 * 60 * 1_000;
const MAX_GUIDANCE_CHATS = 1_000;
const lastGuidanceAt = new Map();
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

async function sendGuidance(sock, remoteJid, text) {
  const lastSentAt = lastGuidanceAt.get(remoteJid);
  if (lastSentAt !== undefined && Date.now() - lastSentAt < GUIDANCE_INTERVAL_MS) {
    return;
  }

  await sock.sendMessage(remoteJid, { text });
  lastGuidanceAt.delete(remoteJid);
  lastGuidanceAt.set(remoteJid, Date.now());
  if (lastGuidanceAt.size > MAX_GUIDANCE_CHATS) {
    lastGuidanceAt.delete(lastGuidanceAt.keys().next().value);
  }
}

async function handleMessage(sock, remoteJid, text) {
  const keywordMatch = matchKeyword(text);
  if (!keywordMatch) {
    try {
      await sendGuidance(
        sock,
        remoteJid,
        'Oi! Aqui é o IAgo. Para deixar algo para o Tiago, mande *recado* seguido da mensagem. Digite *menu* para ver as opções.'
      );
    } catch (error) {
      logger.error({ err: error }, 'Falha ao enviar as orientações.');
    }
    return;
  }

  const context = { remoteJid, text, matchedText: keywordMatch.matchedText };
  try {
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
      await sendGuidance(sock, remoteJid, 'Não consegui executar esse comando agora.');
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
  const next = pending.then(() => handleMessage(sock, remoteJid, text)).finally(() => {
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
