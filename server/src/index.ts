import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './database/client';
import { logger } from './utils/logger';

async function main() {
  await connectDatabase();
  logger.info('Connected to SQLite database');

  const server = createApp().listen(env.PORT, () => {
    logger.info(`Ember & Oak API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(async (err) => {
  logger.error('Failed to start server', err);
  await disconnectDatabase();
  process.exit(1);
});
