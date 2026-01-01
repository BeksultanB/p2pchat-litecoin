import { Router } from 'express';
import { rpc } from '../services/litecoinRpc';
import { asyncHandler } from '../utils/asyncHandler';

export const nodeRouter = Router();

nodeRouter.get(
  '/info',
  asyncHandler(async (req, res) => {
    const wallet = typeof req.query.wallet === 'string' ? req.query.wallet : undefined;

    const [blockchain, network, walletInfo] = await Promise.allSettled([
      rpc.call('getblockchaininfo', [], { wallet }),
      rpc.call('getnetworkinfo', [], { wallet }),
      rpc.call('getwalletinfo', [], { wallet })
    ]);

    res.json({
      ok: true,
      blockchain: blockchain.status === 'fulfilled' ? blockchain.value : null,
      network: network.status === 'fulfilled' ? network.value : null,
      wallet: walletInfo.status === 'fulfilled' ? walletInfo.value : null,
      walletError:
        walletInfo.status === 'rejected'
          ? String((walletInfo.reason as any)?.message ?? walletInfo.reason)
          : null
    });
  })
);


