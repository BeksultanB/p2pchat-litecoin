import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { rpc } from '../services/litecoinRpc';
import { asyncHandler } from '../utils/asyncHandler';
import { resolveWalletTag } from '../utils/wallet';

export const addressesRouter = Router();

const createAddressSchema = z.object({
  label: z.string().min(1).optional(),
  addressType: z.enum(['legacy', 'p2sh-segwit', 'bech32']).optional(),
  wallet: z.string().min(1).optional()
});

addressesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createAddressSchema.parse(req.body);

    const params: unknown[] = [];
    if (body.label !== undefined || body.addressType !== undefined) {
      params.push(body.label ?? '');
    }
    if (body.addressType !== undefined) {
      params.push(body.addressType);
    }

    const address = await rpc.call<string>('getnewaddress', params, { wallet: body.wallet });
    const walletTag = resolveWalletTag(body.wallet);

    await prisma.address.upsert({
      where: { address },
      create: { address, label: body.label ?? null, wallet: walletTag },
      update: { label: body.label ?? undefined, wallet: walletTag }
    });

    res.status(201).json({ ok: true, address, wallet: walletTag });
  })
);

addressesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const wallet = typeof req.query.wallet === 'string' ? req.query.wallet : undefined;
    const where = wallet ? { wallet: resolveWalletTag(wallet) } : undefined;

    const items = await prisma.address.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.json({ ok: true, items });
  })
);

addressesRouter.get(
  '/:address/transactions',
  asyncHandler(async (req, res) => {
    const address = req.params.address;

    const querySchema = z.object({
      skip: z.coerce.number().int().min(0).default(0),
      take: z.coerce.number().int().min(1).max(200).default(50),
      wallet: z.string().min(1).optional()
    });
    const q = querySchema.parse(req.query);

    const addr = await prisma.address.findUnique({ where: { address } });
    const walletTag = q.wallet ? resolveWalletTag(q.wallet) : addr?.wallet;

    const where = walletTag ? { wallet: walletTag, address } : { address };

    const items = await prisma.transaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: q.skip,
      take: q.take
    });

    res.json({ ok: true, items, wallet: walletTag ?? null });
  })
);

addressesRouter.get(
  '/:address',
  asyncHandler(async (req, res) => {
    const address = req.params.address;
    const item = await prisma.address.findUnique({ where: { address } });
    if (!item) return res.status(404).json({ ok: false, error: 'ADDRESS_NOT_FOUND' });
    return res.json({ ok: true, item });
  })
);


