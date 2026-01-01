import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { rpc } from '../services/litecoinRpc';
import { importWalletTransactionByTxid } from '../services/walletTransactions';
import { asyncHandler } from '../utils/asyncHandler';
import { resolveWalletTag } from '../utils/wallet';

export const transfersRouter = Router();

const sendSchema = z.object({
  toAddress: z.string().min(10),
  amount: z.string().regex(/^\d+(\.\d{1,8})?$/),
  comment: z.string().optional(),
  commentTo: z.string().optional(),
  subtractFeeFromAmount: z.boolean().optional(),
  wallet: z.string().min(1).optional()
});

transfersRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = sendSchema.parse(req.body);

    const amountNum = Number(body.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ ok: false, error: 'INVALID_AMOUNT' });
    }

    const params: unknown[] = [body.toAddress, amountNum];
    if (
      body.comment !== undefined ||
      body.commentTo !== undefined ||
      body.subtractFeeFromAmount !== undefined
    ) {
      params.push(body.comment ?? '');
    }
    if (body.commentTo !== undefined || body.subtractFeeFromAmount !== undefined) {
      params.push(body.commentTo ?? '');
    }
    if (body.subtractFeeFromAmount !== undefined) {
      params.push(body.subtractFeeFromAmount);
    }

    const txid = await rpc.call<string>('sendtoaddress', params, { wallet: body.wallet });

    // Пытаемся сразу подтянуть данные из кошелька и сохранить как полноценную транзакцию
    try {
      const item = await importWalletTransactionByTxid(txid, body.wallet);
      return res.status(201).json({ ok: true, txid, item });
    } catch (e: any) {
      // Если gettransaction не отработал (например, нода занята) — сохраняем минимум.
      const walletTag = resolveWalletTag(body.wallet);

      const item = await prisma.transaction.upsert({
        where: { wallet_txid: { wallet: walletTag, txid } },
        create: {
          wallet: walletTag,
          txid,
          direction: 'OUTGOING',
          address: body.toAddress,
          amount: new Prisma.Decimal(`-${body.amount}`),
          raw: { txid, sent: body, importError: String(e?.message ?? e) } as any
        },
        update: {
          direction: 'OUTGOING',
          address: body.toAddress,
          amount: new Prisma.Decimal(`-${body.amount}`),
          raw: { txid, sent: body, importError: String(e?.message ?? e) } as any
        }
      });

      return res.status(201).json({ ok: true, txid, item, warning: 'IMPORTED_MINIMAL' });
    }
  })
);


