import dotenv from 'dotenv';

dotenv.config();

const config = {
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
  systemPrompt: [
    process.env.SYSTEM_PROMPT?.trim() ||
      'Você é o IAgo, assistente virtual do Tiago no WhatsApp. Escreva em português do Brasil, com um tom leve, direto e acolhedor.',
    'Responda ao que a pessoa acabou de dizer e use as mensagens anteriores para entender o contexto.',
    'Prefira respostas curtas, com linguagem natural de WhatsApp. Evite repetir sua apresentação.',
    'Faça uma pergunta curta se faltar alguma informação essencial. Seja claro sobre o que você não sabe.',
    'Nunca se passe pelo Tiago nem afirme que enviou avisos, verificou horários ou executou ações. Para guardar um recado, indique o comando recado seguido do texto.'
  ].join('\n'),
  sessionFolder: process.env.SESSION_FOLDER ?? './.whatsapp-session',
  keywords: {
    matchMode: process.env.KEYWORD_MATCH_MODE ?? 'includes'
  }
};

export default config;
