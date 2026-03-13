require('dotenv').config();

module.exports = {
  mc: {
    host: process.env.MC_HOST || 'localhost',
    port: parseInt(process.env.MC_PORT) || 25565,
    username: process.env.MC_USERNAME || 'MinecraftAI',
    version: process.env.MC_VERSION || '1.20.4',
  },
  ollama: {
    url: process.env.OLLAMA_URL || 'http://localhost:11434',
    model: process.env.OLLAMA_MODEL || 'llama3',
  },
  dashboard: {
    port: parseInt(process.env.DASHBOARD_PORT) || 3000,
  },
  screenshot: {
    intervalMs: parseInt(process.env.SCREENSHOT_INTERVAL_MS) || 60000,
  },
  checkpoint: {
    intervalMs: parseInt(process.env.CHECKPOINT_INTERVAL_MS) || 300000,
  },
  bot: {
    mode: process.env.BOT_MODE || 'explore',
    buildGoal: process.env.BUILD_GOAL || 'You are an AI exploring Minecraft for the first time. Build whatever feels right.',
  },
};
