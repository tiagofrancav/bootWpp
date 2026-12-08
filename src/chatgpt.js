import OpenAI from 'openai';
import config from './config.js';
import logger from './logger.js';

export const isChatGPTConfigured = Boolean(
  config.openaiApiKey && config.openaiApiKey !== 'changeme'
);

const client = isChatGPTConfigured
  ? new OpenAI({ apiKey: config.openaiApiKey, timeout: 20_000, maxRetries: 1 })
  : null;

if (!client) {
  logger.warn('OPENAI_API_KEY nao encontrado. As respostas dinamicas do ChatGPT ficarao desativadas.');
}

export async function askChatGPT(prompt, options = {}) {
  if (!client) {
    throw new Error(
      'ChatGPT indisponivel: defina a variavel de ambiente OPENAI_API_KEY antes de usar respostas dinamicas.'
    );
  }

  const {
    temperature = 0.6,
    model = config.openaiModel,
    systemPrompt = config.systemPrompt,
    history = []
  } = options;

  const completion = await client.chat.completions.create({
    model,
    temperature,
    messages: [
      { role: 'system', content: systemPrompt },
      ...history,
      { role: 'user', content: prompt }
    ]
  });

  const choice = completion.choices?.[0]?.message?.content?.trim();

  if (!choice) {
    throw new Error('Nao recebi resposta do modelo.');
  }

  return choice;
}

export default askChatGPT;
