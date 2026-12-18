import crypto from 'node:crypto';
import { env } from '../config/env';
import { recordProblem } from '../lib/superadmin-store';
import { AppError } from './errors';

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
}

/**
 * Generates a Cloudinary signed upload payload for direct browser-to-Cloudinary uploads.
 * Keeps CLOUDINARY_API_SECRET strictly on the backend.
 */
export function generateCloudinaryUploadSignature(params: {
  folder: string;
  timestamp?: number;
}): {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
} {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary is not configured');
  }

  const timestamp = params.timestamp ?? Math.floor(Date.now() / 1000);
  const toSign = `folder=${params.folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    folder: params.folder,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}

/**
 * Prevents storing raw base64 images in Postgres/JSON by uploading any `data:image/...` URI
 * to Cloudinary under the gym's 6-digit folder and returning the HTTPS URL.
 */
export async function uploadBase64ToCloudinary(
  imageInput: string,
  folder: string
): Promise<string> {
  const trimmed = (imageInput || '').trim();
  if (!trimmed || !trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  if (process.env.VITEST) {
    return trimmed;
  }
  if (!isCloudinaryConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError(400, 'CLOUDINARY_REQUIRED', 'Cloudinary is not configured on the server.');
    }
    return trimmed;
  }

  const signed = generateCloudinaryUploadSignature({ folder });
  const form = new URLSearchParams();
  form.set('file', trimmed);
  form.set('api_key', signed.apiKey);
  form.set('timestamp', String(signed.timestamp));
  form.set('folder', signed.folder);
  form.set('signature', signed.signature);

  const res = await fetch(signed.uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    recordProblem({
      severity: 'high',
      category: 'storage',
      title: `Cloudinary upload failed (${res.status})`,
      details: `Cloud: ${signed.cloudName} | Folder: ${folder} | Error: ${errText.slice(0, 180)}`,
    });
    throw new AppError(400, 'CLOUDINARY_UPLOAD_FAILED', `Image upload failed (${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as { secure_url?: string; url?: string };
  if (!data.secure_url && !data.url) {
    throw new AppError(400, 'CLOUDINARY_UPLOAD_FAILED', 'Cloudinary upload did not return a URL');
  }
  return data.secure_url || data.url || trimmed;
}
