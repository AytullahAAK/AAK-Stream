import crypto from 'node:crypto';
import {
  crc16Ccitt,
  decodeCrockfordBase32,
  encodeCrockfordBase32,
  normalizeActivationCodeInput,
  parseActivationCodeSyntax,
} from '../src/lib/activation/codec';

const EPOCH_UTC_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const MS_PER_DAY = 86_400_000;

function makeDeviceRequestCode(seed: string): {
  requestCode: string;
  deviceHash16: Buffer;
} {
  const digest = crypto.createHash('sha256').update(seed).digest().subarray(0, 16);
  const bytes = Buffer.alloc(20);
  bytes[0] = 0x01;
  digest.copy(bytes, 1);
  bytes[17] = 0x00;
  const crc = crc16Ccitt(bytes.subarray(0, 18));
  bytes.writeUInt16BE(crc, 18);
  const grouped = encodeCrockfordBase32(bytes).match(/.{1,4}/g)!.join('-');
  return {requestCode: `AAKR-${grouped}`, deviceHash16: digest};
}

function buildCanonicalMsg(
  deviceHash16: Buffer,
  tierFlags: number,
  issuedDays: number,
): Buffer {
  const msg = Buffer.alloc(24);
  msg[0] = 0x41;
  msg[1] = 0x41;
  msg[2] = 0x4b;
  msg[3] = 0x01;
  deviceHash16.copy(msg, 4);
  msg[20] = tierFlags;
  msg[21] = 0x00;
  msg.writeUInt16BE(issuedDays, 22);
  return msg;
}

describe('Offline ECDSA Device Activation codec & crypto', () => {
  it('signs a device-bound activation code that verifies only for the matching device', () => {
    const {privateKey, publicKey} = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });

    const devA = makeDeviceRequestCode('AAK-DEV-V1|deviceA|com.aak.stream|Pixel');
    const devB = makeDeviceRequestCode('AAK-DEV-V1|deviceB|com.aak.stream|Galaxy');
    const issuedDays = Math.floor((Date.now() - EPOCH_UTC_MS) / MS_PER_DAY);
    const tierFlags = 0x01;

    const msgA = buildCanonicalMsg(devA.deviceHash16, tierFlags, issuedDays);
    const sig64 = crypto.sign('sha256', msgA, {
      key: privateKey,
      dsaEncoding: 'ieee-p1363',
    });

    const packet = Buffer.alloc(70);
    packet[0] = 0x01;
    packet[1] = tierFlags;
    packet.writeUInt16BE(issuedDays, 2);
    sig64.copy(packet, 4);
    packet.writeUInt16BE(crc16Ccitt(packet.subarray(0, 68)), 68);

    const encoded = `AAKA-${encodeCrockfordBase32(packet).match(/.{1,4}/g)!.join('-')}`;

    // Client syntax & normalization accepts lowercase/whitespace variations
    const normalized = normalizeActivationCodeInput(
      encoded.toLowerCase().replace(/-/g, ' '),
    );
    const parsed = parseActivationCodeSyntax(normalized);
    expect(parsed.version).toBe(1);
    expect(parsed.tierFlags).toBe(1);

    // Same device (including after reinstall) reconstructs identical canonical message & verifies
    const msgReinstallA = buildCanonicalMsg(
      devA.deviceHash16,
      parsed.tierFlags,
      parsed.issuedDays,
    );
    expect(
      crypto.verify(
        'sha256',
        msgReinstallA,
        {key: publicKey, dsaEncoding: 'ieee-p1363'},
        Buffer.from(parsed.signature64),
      ),
    ).toBe(true);

    // Different device reconstructs a different hash and fails signature verification
    const msgOtherB = buildCanonicalMsg(
      devB.deviceHash16,
      parsed.tierFlags,
      parsed.issuedDays,
    );
    expect(
      crypto.verify(
        'sha256',
        msgOtherB,
        {key: publicKey, dsaEncoding: 'ieee-p1363'},
        Buffer.from(parsed.signature64),
      ),
    ).toBe(false);
  });

  it('rejects activation codes with single-character checksum typos', () => {
    const validPacket = new Uint8Array(70);
    validPacket[0] = 0x01;
    validPacket[1] = 0x01;
    validPacket[2] = 0x00;
    validPacket[3] = 0x20;
    const crc = crc16Ccitt(validPacket.subarray(0, 68));
    validPacket[68] = (crc >> 8) & 0xff;
    validPacket[69] = crc & 0xff;

    const code = `AAKA-${encodeCrockfordBase32(validPacket)}`;
    expect(() => parseActivationCodeSyntax(code)).not.toThrow();

    const lastChar = code[code.length - 1];
    const alteredLast = lastChar === 'Z' ? '0' : 'Z';
    const tampered = code.slice(0, -1) + alteredLast;
    expect(() => parseActivationCodeSyntax(tampered)).toThrow(/checksum/i);
  });

  it('handles Crockford O/0 and I/L/1 ambiguity decoding', () => {
    const raw = Uint8Array.from([1, 2, 3, 4, 5]);
    const enc = encodeCrockfordBase32(raw).replace(/0/g, 'O').replace(/1/g, 'l');
    const dec = decodeCrockfordBase32(enc, 5);
    expect(Array.from(dec)).toEqual([1, 2, 3, 4, 5]);
  });
});
