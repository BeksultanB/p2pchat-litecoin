import { Prisma, TransactionDirection } from '@prisma/client';
import { prisma } from '../db/prisma';
import { resolveWalletTag } from '../utils/wallet';
import { rpc } from './litecoinRpc';

export type WalletGetTransactionResult = {
  amount: number;
  fee?: number;
  confirmations?: number;
  blockhash?: string;
  blocktime?: number;
  txid: string;
  time?: number;
  timereceived?: number;
  details?: Array<{
    address?: string;
    category?: string;
    amount?: number;
    fee?: number;
    [k: string]: unknown;
  }>;
  [k: string]: unknown;
};

function pickDirection(details: WalletGetTransactionResult['details']): TransactionDirection {
  const categories = new Set(
    (details ?? [])
      .map((d) => (typeof d.category === 'string' ? d.category : ''))
      .filter(Boolean)
  );

  const hasSend = categories.has('send');
  const hasReceive = categories.has('receive');

  if (hasSend && hasReceive) return TransactionDirection.INTERNAL;
  if (hasSend) return TransactionDirection.OUTGOING;
  if (hasReceive) return TransactionDirection.INCOMING;
  return TransactionDirection.UNKNOWN;
}

function pickPrimaryAddress(
  direction: TransactionDirection,
  details?: WalletGetTransactionResult['details']
): string | null {
  const list = (details ?? []).filter((d) => typeof d.address === 'string');
  if (list.length === 0) return null;

  if (direction === TransactionDirection.INCOMING) {
    const d = list.find((x) => x.category === 'receive');
    return (d?.address as string) ?? (list[0].address as string);
  }
  if (direction === TransactionDirection.OUTGOING) {
    const d = list.find((x) => x.category === 'send');
    return (d?.address as string) ?? (list[0].address as string);
  }

  return list[0].address as string;
}

function toDecimal(val: unknown): Prisma.Decimal {
  if (typeof val === 'number') return new Prisma.Decimal(String(val));
  if (typeof val === 'string') return new Prisma.Decimal(val);
  return new Prisma.Decimal('0');
}

export async function fetchWalletTransaction(txid: string, wallet?: string) {
  return rpc.call<WalletGetTransactionResult>('gettransaction', [txid, true], { wallet });
}

export async function upsertWalletTransactionFromRpc(rpcTx: WalletGetTransactionResult, wallet?: string) {
  const walletTag = resolveWalletTag(wallet);
  const direction = pickDirection(rpcTx.details);
  const primaryAddress = pickPrimaryAddress(direction, rpcTx.details);

  const amount = toDecimal(rpcTx.amount);
  const fee = rpcTx.fee === undefined ? null : toDecimal(rpcTx.fee);

  const confirmations = typeof rpcTx.confirmations === 'number' ? rpcTx.confirmations : null;
  const blockhash = typeof rpcTx.blockhash === 'string' ? rpcTx.blockhash : null;
  const blocktime = typeof rpcTx.blocktime === 'number' ? rpcTx.blocktime : null;
  const time = typeof rpcTx.time === 'number' ? rpcTx.time : null;
  const timereceived = typeof rpcTx.timereceived === 'number' ? rpcTx.timereceived : null;

  return prisma.transaction.upsert({
    where: { wallet_txid: { wallet: walletTag, txid: rpcTx.txid } },
    create: {
      wallet: walletTag,
      txid: rpcTx.txid,
      direction,
      address: primaryAddress,
      amount,
      fee,
      confirmations,
      blockhash,
      blocktime,
      time,
      timereceived,
      raw: rpcTx as any
    },
    update: {
      direction,
      address: primaryAddress,
      amount,
      fee,
      confirmations,
      blockhash,
      blocktime,
      time,
      timereceived,
      raw: rpcTx as any
    }
  });
}

export async function importWalletTransactionByTxid(txid: string, wallet?: string) {
  const rpcTx = await fetchWalletTransaction(txid, wallet);
  return upsertWalletTransactionFromRpc(rpcTx, wallet);
}

export async function syncWalletTransactions(params: {
  wallet?: string;
  count: number;
  skip: number;
  includeWatchOnly: boolean;
}) {
  const list = await rpc.call<any[]>(
    'listtransactions',
    ['*', params.count, params.skip, params.includeWatchOnly],
    { wallet: params.wallet }
  );

  const txids = Array.from(
    new Set(
      list
        .map((t) => (t && typeof t.txid === 'string' ? t.txid : null))
        .filter((x): x is string => !!x)
    )
  );

  let importedCount = 0;
  const errors: Array<{ txid: string; error: string }> = [];

  for (const txid of txids) {
    try {
      await importWalletTransactionByTxid(txid, params.wallet);
      importedCount += 1;
    } catch (e: any) {
      errors.push({ txid, error: String(e?.message ?? e) });
    }
  }

  return { txids, importedCount, errors };
}


