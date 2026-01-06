import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './db/prisma';
import { startAutoSync } from './services/autoSync';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`[server] listening on port ${env.PORT}`);
  startAutoSync();
});

async function shutdown(signal: string) {
  console.log(`[server] received ${signal}, shutting down...`);

  server.close(async () => {
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  });

  setTimeout(() => process.exit(1), 10_000).unref();
}

['SIGINT', 'SIGTERM'].forEach((sig) => {
  process.on(sig, () => void shutdown(sig));
});


