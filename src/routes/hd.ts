import { Router } from 'express';
import { z } from 'zod';
import * as bip39 from 'bip39';
import * as bitcoin from 'bitcoinjs-lib';
import { BIP32Factory } from 'bip32';
import * as ecc from 'tiny-secp256k1';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import { rpc } from '../services/litecoinRpc';
import { decryptSecret, encryptSecret } from '../utils/crypto';
import { asyncHandler } from '../utils/asyncHandler';
import { getLitecoinNetwork, type LitecoinChain } from '../utils/litecoinNetwork';
import { resolveWalletTag } from '../utils/wallet';

const bip32 = BIP32Factory(ecc);

export const hdRouter = Router();

const addressTypeSchema = z.enum(['legacy', 'p2sh-segwit', 'bech32']);

async function detectChain(): Promise<LitecoinChain> {
  if (env.LTC_CHAIN) return env.LTC_CHAIN;

  try {
    const info = await rpc.call<any>('getblockchaininfo', []);
    const chain = typeof info?.chain === 'string' ? info.chain : null;
    if (chain === 'main' || chain === 'test' || chain === 'regtest') return chain;
  } catch {
    // ignore
  }

  return 'main';
}

function purposeByAddressType(addressType: z.infer<typeof addressTypeSchema>): 44 | 49 | 84 {
  if (addressType === 'legacy') return 44;
  if (addressType === 'p2sh-segwit') return 49;
  return 84; // bech32
}

function deriveAddressFromMnemonic(params: {
  mnemonic: string;
  chain: LitecoinChain;
  addressType: z.infer<typeof addressTypeSchema>;
  index: number;
}) {
  const purpose = purposeByAddressType(params.addressType);
  const path = `m/${purpose}'/2'/0'/0/${params.index}`;

  const seed = bip39.mnemonicToSeedSync(params.mnemonic);
  const root = bip32.fromSeed(seed);
  const child = root.derivePath(path);

  const network = getLitecoinNetwork(params.chain);
  const pubkey = Buffer.from(child.publicKey);

  const address =
    params.addressType === 'legacy'
      ? bitcoin.payments.p2pkh({ pubkey, network }).address
      : params.addressType === 'p2sh-segwit'
        ? bitcoin.payments.p2sh({
            redeem: bitcoin.payments.p2wpkh({ pubkey, network }),
            network
          }).address
        : bitcoin.payments.p2wpkh({ pubkey, network }).address;

  if (!address) throw new Error('Failed to derive address');
  return { address, path };
}

async function importWatchOnlyAddress(params: { address: string; label: string; rescan: boolean; wallet?: string }) {
  // 1) importaddress (legacy wallets)
  try {
    await rpc.call('importaddress', [params.address, params.label, params.rescan], { wallet: params.wallet });
    return { method: 'importaddress' as const };
  } catch (e1: any) {
    // 2) importdescriptors (descriptor wallets)
    try {
      const req = [
        {
          desc: `addr(${params.address})`,
          timestamp: 'now',
          label: params.label
        }
      ];
      await rpc.call('importdescriptors', [req], { wallet: params.wallet });
      return { method: 'importdescriptors' as const };
    } catch (e2: any) {
      const m1 = String(e1?.message ?? e1);
      const m2 = String(e2?.message ?? e2);
      throw new Error(`WATCH_ONLY_IMPORT_FAILED: ${m1} | fallback: ${m2}`);
    }
  }
}

hdRouter.post(
  '/wallets',
  asyncHandler(async (req, res) => {
    const bodySchema = z.object({
      label: z.string().min(1).optional(),
      strength: z.coerce
        .number()
        .int()
        .min(128)
        .max(256)
        .default(128)
        .refine((n) => n % 32 === 0, 'strength must be a multiple of 32'),
      chain: z.enum(['main', 'test', 'regtest']).optional()
    });

    const body = bodySchema.parse(req.body);
    const chain = (body.chain ?? (await detectChain())) as LitecoinChain;

    const mnemonic = bip39.generateMnemonic(body.strength);
    const mnemonicEnc = encryptSecret(mnemonic, env.SEED_ENCRYPTION_KEY);

    const wallet = await prisma.hdWallet.create({
      data: { label: body.label ?? null, mnemonicEnc, chain }
    });

    res.status(201).json({
      ok: true,
      wallet: { id: wallet.id, label: wallet.label, chain: wallet.chain, createdAt: wallet.createdAt },
      mnemonic,
      warning: env.SEED_ENCRYPTION_KEY ? undefined : 'SEED_STORED_IN_PLAINTEXT_SET_SEED_ENCRYPTION_KEY'
    });
  })
);

hdRouter.get(
  '/wallets',
  asyncHandler(async (_req, res) => {
    const items = await prisma.hdWallet.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        label: true,
        chain: true,
        createdAt: true,
        updatedAt: true
      }
    });
    res.json({ ok: true, items });
  })
);

hdRouter.get(
  '/wallets/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const wallet = await prisma.hdWallet.findUnique({
      where: { id },
      select: { id: true, label: true, chain: true, createdAt: true, updatedAt: true }
    });
    if (!wallet) return res.status(404).json({ ok: false, error: 'HD_WALLET_NOT_FOUND' });

    const addresses = await prisma.address.findMany({
      where: { hdWalletId: id },
      orderBy: [{ hdIndex: 'desc' }, { createdAt: 'desc' }],
      take: 50
    });

    return res.json({ ok: true, wallet, addresses });
  })
);

hdRouter.post(
  '/wallets/:id/addresses',
  asyncHandler(async (req, res) => {
    const id = req.params.id;

    const bodySchema = z.object({
      index: z.coerce.number().int().min(0).max(1_000_000).optional(),
      addressType: addressTypeSchema.optional().default('bech32'),
      label: z.string().min(1).optional(),

      // Имя кошелька на ноде (multiwallet). Если не задано — используется env.LTC_RPC_WALLET (если есть).
      wallet: z.string().min(1).optional(),

      monitor: z.union([z.boolean(), z.string()]).optional().default(true),
      rescan: z.union([z.boolean(), z.string()]).optional().default(false)
    });

    const body = bodySchema.parse(req.body);

    const wallet = await prisma.hdWallet.findUnique({ where: { id } });
    if (!wallet) return res.status(404).json({ ok: false, error: 'HD_WALLET_NOT_FOUND' });

    const monitor =
      typeof body.monitor === 'boolean'
        ? body.monitor
        : ['1', 'true', 'yes', 'y'].includes(String(body.monitor).toLowerCase());

    const rescan =
      typeof body.rescan === 'boolean' ? body.rescan : ['1', 'true', 'yes', 'y'].includes(String(body.rescan).toLowerCase());

    const last = await prisma.address.findFirst({
      where: { hdWalletId: id, hdIndex: { not: null } },
      orderBy: { hdIndex: 'desc' },
      select: { hdIndex: true }
    });

    const index = body.index ?? ((last?.hdIndex ?? -1) + 1);
    const chain = (wallet.chain as LitecoinChain) ?? (await detectChain());

    const mnemonic = decryptSecret(wallet.mnemonicEnc, env.SEED_ENCRYPTION_KEY);

    const { address, path } = deriveAddressFromMnemonic({
      mnemonic,
      chain,
      addressType: body.addressType,
      index
    });

    const walletTag = resolveWalletTag(body.wallet);
    const label = body.label ?? `hd:${wallet.id}:${index}`;

    let importResult: { method: 'importaddress' | 'importdescriptors' } | null = null;
    let monitorEnabled = false;

    if (monitor) {
      importResult = await importWatchOnlyAddress({
        address,
        label,
        rescan,
        wallet: body.wallet
      });
      monitorEnabled = true;
    }

    await prisma.address.upsert({
      where: { address },
      create: {
        address,
        label,
        wallet: walletTag,
        hdWalletId: wallet.id,
        hdPath: path,
        hdIndex: index,
        addressType: body.addressType,
        isMonitored: monitorEnabled
      },
      update: {
        label,
        wallet: walletTag,
        hdWalletId: wallet.id,
        hdPath: path,
        hdIndex: index,
        addressType: body.addressType,
        isMonitored: monitorEnabled
      }
    });

    res.status(201).json({
      ok: true,
      address,
      path,
      index,
      chain,
      addressType: body.addressType,
      wallet: walletTag,
      monitored: monitorEnabled,
      import: importResult
    });
  })
);


