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
  LTC_RPC_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000)
});

export const env = envSchema.parse(process.env);


