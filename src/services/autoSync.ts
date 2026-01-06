import { env } from '../config/env';
import { prisma } from '../db/prisma';
import { syncWalletTransactions } from './walletTransactions';

function walletTagToRpcWallet(walletTag: string): string | undefined {
  // "__default__" означает "без /wallet/<name>" (если не задан глобальный LTC_RPC_WALLET)
  if (walletTag === '__default__' && !env.LTC_RPC_WALLET) return undefined;
  return walletTag;
}

export function startAutoSync() {
  if (env.AUTO_SYNC_INTERVAL_MS <= 0) {
    console.log('[auto-sync] disabled (AUTO_SYNC_INTERVAL_MS=0)');
    return;
  }

  console.log(`[auto-sync] enabled, interval=${env.AUTO_SYNC_INTERVAL_MS}ms, count=${env.AUTO_SYNC_COUNT}`);

  const tick = async () => {
    const wallets = await prisma.address.findMany({
      where: { isMonitored: true },
      select: { wallet: true },
      distinct: ['wallet']
    });

    for (const w of wallets) {
      const rpcWallet = walletTagToRpcWallet(w.wallet);
      try {
        const res = await syncWalletTransactions({
          wallet: rpcWallet,
          count: env.AUTO_SYNC_COUNT,
          skip: 0,
          includeWatchOnly: true
        });

        if (res.importedCount > 0 || res.errors.length > 0) {
          console.log(
            `[auto-sync] wallet=${w.wallet} imported=${res.importedCount} errors=${res.errors.length}`
          );
        }
      } catch (e: any) {
        console.warn(`[auto-sync] wallet=${w.wallet} error=${String(e?.message ?? e)}`);
      }
    }
  };

  // первый прогон чуть позже старта, чтобы не мешать прогреву
  const timer = setInterval(() => void tick(), env.AUTO_SYNC_INTERVAL_MS);
  timer.unref();

  // разовый прогон сразу, но без await (не блокируем старт сервера)
  void tick();
}


