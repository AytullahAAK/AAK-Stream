const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const EPOCH_UTC_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const MS_PER_DAY = 86_400_000;

export function crc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

export function encodeCrockfordBase32(bytes: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bitsLeft = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    buffer = (buffer << 8) | bytes[i];
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      const idx = (buffer >> (bitsLeft - 5)) & 0x1f;
      bitsLeft -= 5;
      out += CROCKFORD_ALPHABET[idx];
    }
  }
  if (bitsLeft > 0) {
    const idx = (buffer << (5 - bitsLeft)) & 0x1f;
    out += CROCKFORD_ALPHABET[idx];
  }
  return out;
}

export function decodeCrockfordBase32(
  input: string,
  expectedByteLength?: number,
): Uint8Array {
  const clean = input
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  if (!clean.length) {
    throw new Error('Activation code is empty');
  }

  let buffer = 0;
  let bitsLeft = 0;
  const out: number[] = [];

  for (let i = 0; i < clean.length; i += 1) {
    const idx = CROCKFORD_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error(`Invalid character "${clean[i]}" in code`);
    }
    buffer = (buffer << 5) | idx;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      out.push((buffer >> (bitsLeft - 8)) & 0xff);
      bitsLeft -= 8;
    }
  }

  const result = Uint8Array.from(out);
  if (expectedByteLength !== undefined && result.length !== expectedByteLength) {
    throw new Error(
      `Invalid code length (expected ${expectedByteLength} bytes, got ${result.length})`,
    );
  }
  return result;
}

export function normalizeActivationCodeInput(raw: string): string {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/^AAKA(?:-|:|\s)*/i, '')
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  const groups = clean.match(/.{1,4}/g);
  return groups ? `AAKA-${groups.join('-')}` : '';
}

export interface ParsedActivationCode {
  version: number;
  tierFlags: number;
  issuedDays: number;
  issuedDateIso: string;
  signature64: Uint8Array;
}

/**
 * Client-side structural + CRC-16 sanity parser before submitting to native
 * Android ECDSA P-256 verification. Does NOT grant activation on its own.
 */
export function parseActivationCodeSyntax(rawCode: string): ParsedActivationCode {
  const trimmed = rawCode.trim().toUpperCase();
  const body = trimmed.startsWith('AAKA')
    ? trimmed.replace(/^AAKA(?:-|:|\s)*/, '')
    : trimmed;

  const packet = decodeCrockfordBase32(body, 70);
  if (packet[0] !== 0x01) {
    throw new Error(`Unsupported activation code version (${packet[0]})`);
  }

  const expectedCrc = (packet[68] << 8) | packet[69];
  const actualCrc = crc16Ccitt(packet.subarray(0, 68));
  if (expectedCrc !== actualCrc) {
    throw new Error('Activation code checksum failed. Please check for typos.');
  }

  const tierFlags = packet[1];
  const issuedDays = (packet[2] << 8) | packet[3];
  const issuedDateIso = new Date(EPOCH_UTC_MS + issuedDays * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);

  return {
    version: packet[0],
    tierFlags,
    issuedDays,
    issuedDateIso,
    signature64: packet.subarray(4, 68),
  };
}
