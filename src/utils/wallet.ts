import { env } from '../config/env';

/**
 * Имя кошелька, под которым мы сохраняем данные в БД.
 * Если кошелёк не задан, используем "__default__".
 */
export function resolveWalletTag(wallet?: string): string {
  return wallet ?? env.LTC_RPC_WALLET ?? '__default__';
}


