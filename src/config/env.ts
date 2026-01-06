import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().optional().default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  API_KEY: z.string().min(1).optional(),

  DATABASE_URL: z.string().min(1),

  LTC_RPC_URL: z.string().url(),
  LTC_RPC_USER: z.string().min(1),
  LTC_RPC_PASS: z.string().min(1),
  LTC_RPC_WALLET: z.string().min(1).optional(),
  LTC_RPC_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

  /**
   * Если задано — сид-фразы будут храниться в БД в зашифрованном виде.
   * Можно задать любую строку (ключ будет приведён к 32 байтам через SHA-256).
   */
  SEED_ENCRYPTION_KEY: z.string().min(1).optional(),

  /**
   * Авто-мониторинг транзакций (через listtransactions/gettransaction).
   * Если interval = 0 — фоновый sync отключён.
   */
  AUTO_SYNC_INTERVAL_MS: z.coerce.number().int().min(0).default(30_000),
  AUTO_SYNC_COUNT: z.coerce.number().int().min(1).max(500).default(200),

  /**
   * Сеть для генерации адресов (если RPC недоступен).
   * Обычно можно не задавать — сервис попробует определить сеть через getblockchaininfo.
   */
  LTC_CHAIN: z.enum(['main', 'test', 'regtest']).optional()
});

export const env = envSchema.parse(process.env);


