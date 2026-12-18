import crypto from 'node:crypto';

function getEncryptionKey(): Buffer {
  const configured = process.env.GYM_CODE_ENCRYPTION_KEY;
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error('GYM_CODE_ENCRYPTION_KEY must be configured (>= 32 chars) in production');
    }
    return crypto.createHash('sha256').update(configured).digest();
  }
  const raw = configured || process.env.JWT_ACCESS_SECRET || 'dev-gym-code-key';
  return crypto.createHash('sha256').update(raw).digest();
}

function getHmacKey(): Buffer {
  const configured = process.env.GYM_CODE_HMAC_KEY;
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error('GYM_CODE_HMAC_KEY must be configured (>= 32 chars) in production');
    }
    return crypto.createHash('sha256').update(configured).digest();
  }
  const raw = configured || process.env.JWT_REFRESH_SECRET || 'dev-gym-hmac-key';
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptGymCode(plainCode: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainCode, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptGymCode(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Invalid encrypted gym code format');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function blindIndexGymCode(plainCode: string): string {
  return crypto.createHmac('sha256', getHmacKey()).update(plainCode.trim()).digest('hex');
}

// RFC 6238 TOTP (Base32 secret, 30s window, 6 digits)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32ToBuffer(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function computeTotpCode(secret: string, counterOffset = 0): string {
  const step = Math.floor(Date.now() / 1000 / 30) + counterOffset;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', base32ToBuffer(secret)).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}

export function verifyTotp(secret: string, code: string): boolean {
  const clean = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const cleanBuf = Buffer.from(clean, 'utf8');
  let matched = false;
  for (const offset of [-1, 0, 1]) {
    const candidateBuf = Buffer.from(computeTotpCode(secret, offset), 'utf8');
    if (candidateBuf.length === cleanBuf.length && crypto.timingSafeEqual(candidateBuf, cleanBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function buildTotpUri(email: string, secret: string, issuer = 'GYM OS SuperAdmin'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(crypto.randomBytes(4).toString('hex').toUpperCase());
  }
  return codes;
}
