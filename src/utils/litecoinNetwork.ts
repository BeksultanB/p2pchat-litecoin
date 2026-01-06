import type { Network } from 'bitcoinjs-lib';

export type LitecoinChain = 'main' | 'test' | 'regtest';

export const litecoinMainnet: Network = {
  messagePrefix: '\x19Litecoin Signed Message:\n',
  bech32: 'ltc',
  // Версии для extended keys (xpub/xprv-аналоги). На генерацию адресов напрямую не влияют.
  bip32: { public: 0x019da462, private: 0x019d9cfe },
  pubKeyHash: 0x30,
  scriptHash: 0x32,
  wif: 0xb0
};

export const litecoinTestnet: Network = {
  messagePrefix: '\x19Litecoin Signed Message:\n',
  bech32: 'tltc',
  // Обычно testnet использует tpub/tprv версии
  bip32: { public: 0x0436f6e1, private: 0x0436ef7d },
  pubKeyHash: 0x6f,
  scriptHash: 0x3a,
  wif: 0xef
};

// В Litecoin regtest HRP часто отличается от testnet (аналогично bcrt vs tb в Bitcoin).
// Если у тебя regtest и адреса не принимаются нодой — скажи, поправим параметры под твою сборку.
export const litecoinRegtest: Network = {
  ...litecoinTestnet,
  bech32: 'rltc'
};

export function getLitecoinNetwork(chain: LitecoinChain): Network {
  if (chain === 'main') return litecoinMainnet;
  if (chain === 'regtest') return litecoinRegtest;
  return litecoinTestnet;
}


