import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/gym_os'),
  JWT_ACCESS_SECRET: isProd
    ? z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars in production')
    : z.string().min(16).default('dev_access_secret_change_me_in_prod_32chars'),
  JWT_REFRESH_SECRET: isProd
    ? z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars in production')
    : z.string().min(16).default('dev_refresh_secret_change_me_in_prod_32chars'),
  GYM_CODE_ENCRYPTION_KEY: isProd
    ? z.string().min(32, 'GYM_CODE_ENCRYPTION_KEY must be at least 32 chars in production')
    : z.string().min(16).optional(),
  GYM_CODE_HMAC_KEY: isProd
    ? z.string().min(32, 'GYM_CODE_HMAC_KEY must be at least 32 chars in production')
    : z.string().min(16).optional(),
  SUPERADMIN_JWT_SECRET: z.string().min(32).optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().default(isProd ? '15m' : '24h'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('noreply@gymos.local'),
  SMTP_REPLY_TO: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  OTP_EXPIRES_MINUTES: z.coerce.number().int().positive().default(10),
});

export const env = envSchema.parse(process.env);
