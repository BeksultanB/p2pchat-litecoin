import axios from 'axios';
import { env } from '../config/env';

type RpcEnvelope<T> = {
  result: T;
  error: null | { code: number; message: string };
  id: string | number | null;
};

function buildRpcUrl(baseUrl: string, wallet?: string): string {
  if (!wallet) return baseUrl;

  const u = new URL(baseUrl);
  const basePath = u.pathname.replace(/\/$/, '');
  u.pathname = `${basePath}/wallet/${encodeURIComponent(wallet)}`;
  return u.toString();
}

export class LitecoinRpcClient {
  async call<T = unknown>(
    method: string,
    params: unknown[] = [],
    opts?: { wallet?: string }
  ): Promise<T> {
    const wallet = opts?.wallet ?? env.LTC_RPC_WALLET;
    const url = buildRpcUrl(env.LTC_RPC_URL, wallet);

    const payload = {
      jsonrpc: '1.0',
      id: 'litecoin-rpc-ms',
      method,
      params
    };

    try {
      const resp = await axios.post<RpcEnvelope<T>>(url, payload, {
        auth: { username: env.LTC_RPC_USER, password: env.LTC_RPC_PASS },
        timeout: env.LTC_RPC_TIMEOUT_MS,
        headers: { 'content-type': 'application/json' }
      });

      if (resp.data?.error) {
        const err = new Error(`RPC error ${resp.data.error.code}: ${resp.data.error.message}`);
        (err as any).rpc = resp.data.error;
        throw err;
      }

      return resp.data.result;
    } catch (e: any) {
      if (axios.isAxiosError(e)) {
        const status = e.response?.status;
        const data = e.response?.data as any;
        const details =
          typeof data === 'string'
            ? data
            : data?.error?.message
              ? `RPC error ${data.error.code}: ${data.error.message}`
              : data
                ? JSON.stringify(data)
                : e.message;

        throw new Error(`RPC HTTP ${status ?? 'ERR'}: ${details}`);
      }
      throw e;
    }
  }
}

export const rpc = new LitecoinRpcClient();


