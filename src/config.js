import dotenv from 'dotenv';

dotenv.config();

const config = {
  sessionFolder: process.env.SESSION_FOLDER ?? './.whatsapp-session',
  keywords: {
    matchMode: process.env.KEYWORD_MATCH_MODE ?? 'includes'
  }
};

export default config;
