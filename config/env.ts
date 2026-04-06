import { z } from 'zod';
import dotenv from 'dotenv';

import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const envSchema = z.object({
  MONGODB_URI: z.string().url(),
  REDIS_URL: z.string().url(),
  PORT: z.string().default('3000'),
  USER_NAME: z.string().min(1),
  PASSWORD: z.string().min(1),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().optional(),
  SERVICE_URL: z.string().url().default('http://localhost:3000'),
});

export const env = envSchema.parse(process.env);
