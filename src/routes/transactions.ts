import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { importWalletTransactionByTxid, syncWalletTransactions } from '../services/walletTransactions';
import { asyncHandler } from '../utils/asyncHandler';
import { resolveWalletTag } from '../utils/wallet';

export const transactionsRouter = Router();

transactionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const querySchema = z.object({
      wallet: z.string().min(1).optional(),
      address: z.string().min(1).optional(),
      skip: z.coerce.number().int().min(0).default(0),
      take: z.coerce.number().int().min(1).max(200).default(50)
    });

    const q = querySchema.parse(req.query);
    const whereObj: Record<string, unknown> = {};
    if (q.wallet) whereObj.wallet = resolveWalletTag(q.wallet);
    if (q.address) whereObj.address = q.address;
    const where = Object.keys(whereObj).length > 0 ? whereObj : undefined;

    const items = await prisma.transaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: q.skip,
      take: q.take
    });

    res.json({ ok: true, items });
  })
);

transactionsRouter.get(
  '/:txid',
  asyncHandler(async (req, res) => {
    const txid = req.params.txid;
    const wallet = typeof req.query.wallet === 'string' ? req.query.wallet : undefined;

    const importFlag =
      typeof req.query.import === 'string'
        ? ['1', 'true', 'yes', 'y'].includes(req.query.import.toLowerCase())
        : false;

    const walletTag = resolveWalletTag(wallet);

    let item = await prisma.transaction.findUnique({
      where: { wallet_txid: { wallet: walletTag, txid } }
    });

    if (!item && importFlag) {
      item = await importWalletTransactionByTxid(txid, wallet);
    }

    if (!item) return res.status(404).json({ ok: false, error: 'TX_NOT_FOUND' });
    return res.json({ ok: true, item });
  })
);

transactionsRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    const bodySchema = z.object({
      txid: z.string().min(10),
      wallet: z.string().min(1).optional()
    });

    const body = bodySchema.parse(req.body);
    const item = await importWalletTransactionByTxid(body.txid, body.wallet);

    res.status(201).json({ ok: true, item });
  })
);

transactionsRouter.post(
  '/sync',
  asyncHandler(async (req, res) => {
    const bodySchema = z.object({
      wallet: z.string().min(1).optional(),
      count: z.coerce.number().int().min(1).max(500).default(100),
      skip: z.coerce.number().int().min(0).default(0),
      includeWatchOnly: z.union([z.boolean(), z.string()]).optional()
    });

    const body = bodySchema.parse(req.body);

    const includeWatchOnly =
      typeof body.includeWatchOnly === 'boolean'
        ? body.includeWatchOnly
        : typeof body.includeWatchOnly === 'string'
          ? ['1', 'true', 'yes', 'y'].includes(body.includeWatchOnly.toLowerCase())
          : true;

    const result = await syncWalletTransactions({
      wallet: body.wallet,
      count: body.count,
      skip: body.skip,
      includeWatchOnly
    });

    res.json({ ok: true, ...result });
  })
);


