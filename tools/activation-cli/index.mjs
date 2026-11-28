import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const DEFAULT_KEYS_DIR = path.join(PROJECT_ROOT, '.keys');
const DEFAULT_PRIV_PATH = path.join(DEFAULT_KEYS_DIR, 'aak-activation-private.pem');
const DEFAULT_PUB_PATH = path.join(DEFAULT_KEYS_DIR, 'aak-activation-public.pem');

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const EPOCH_UTC_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const MS_PER_DAY = 86_400_000;

function crc16Ccitt(bytes) {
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

function encodeCrockford(bytes) {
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

function decodeCrockford(input, expectedBytes) {
  const clean = input
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  let buffer = 0;
  let bitsLeft = 0;
  const out = [];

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
  if (expectedBytes !== undefined && result.length !== expectedBytes) {
    throw new Error(
      `Unexpected decoded length: expected ${expectedBytes} bytes, got ${result.length}`,
    );
  }
  return result;
}

function group4(str) {
  return str.match(/.{1,4}/g)?.join('-') ?? str;
}

function parseRequestCode(requestCode) {
  const trimmed = requestCode.trim().toUpperCase();
  const body = trimmed.startsWith('AAKR')
    ? trimmed.replace(/^AAKR[-:\s]*/, '')
    : trimmed;
  const bytes = decodeCrockford(body, 20);
  const version = bytes[0];
  if (version !== 0x01) {
    throw new Error(`Unsupported request code version: ${version}`);
  }
  const expectedCrc = (bytes[18] << 8) | bytes[19];
  const actualCrc = crc16Ccitt(bytes.subarray(0, 18));
  if (expectedCrc !== actualCrc) {
    throw new Error('Request code checksum mismatch (possible typo)');
  }
  return {
    version,
    deviceHash16: Buffer.from(bytes.subarray(1, 17)),
    flags: bytes[17],
  };
}

function buildCanonicalMessage(deviceHash16, tierFlags, issuedDays) {
  const msg = Buffer.alloc(24);
  msg[0] = 0x41; // 'A'
  msg[1] = 0x41; // 'A'
  msg[2] = 0x4b; // 'K'
  msg[3] = 0x01; // version 1
  deviceHash16.copy(msg, 4);
  msg[20] = tierFlags & 0xff;
  msg[21] = 0x00;
  msg.writeUInt16BE(issuedDays & 0xffff, 22);
  return msg;
}

function signRequestCode(requestCode, privateKeyPem, options = {}) {
  const {deviceHash16} = parseRequestCode(requestCode);
  const tierFlags = options.tierFlags ?? 0x01;
  const nowDays = Math.max(
    0,
    Math.min(0xffff, Math.floor((Date.now() - EPOCH_UTC_MS) / MS_PER_DAY)),
  );
  const issuedDays = options.issuedDays ?? nowDays;

  const message = buildCanonicalMessage(deviceHash16, tierFlags, issuedDays);
  const signature64 = crypto.sign('sha256', message, {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });

  if (signature64.length !== 64) {
    throw new Error(`Expected 64-byte P-256 signature, got ${signature64.length}`);
  }

  const packet = Buffer.alloc(70);
  packet[0] = 0x01; // version
  packet[1] = tierFlags & 0xff;
  packet.writeUInt16BE(issuedDays & 0xffff, 2);
  signature64.copy(packet, 4);
  const crc = crc16Ccitt(packet.subarray(0, 68));
  packet.writeUInt16BE(crc, 68);

  const encoded = encodeCrockford(packet);
  return `AAKA-${group4(encoded)}`;
}

function verifyActivationCode(requestCode, activationCode, publicKeyPem) {
  const {deviceHash16} = parseRequestCode(requestCode);
  const trimmed = activationCode.trim().toUpperCase();
  const body = trimmed.startsWith('AAKA')
    ? trimmed.replace(/^AAKA[-:\s]*/, '')
    : trimmed;
  const packet = Buffer.from(decodeCrockford(body, 70));
  if (packet[0] !== 0x01) {
    throw new Error(`Unsupported activation version: ${packet[0]}`);
  }
  const expectedCrc = packet.readUInt16BE(68);
  const actualCrc = crc16Ccitt(packet.subarray(0, 68));
  if (expectedCrc !== actualCrc) {
    throw new Error('Activation code checksum mismatch');
  }
  const tierFlags = packet[1];
  const issuedDays = packet.readUInt16BE(2);
  const signature64 = packet.subarray(4, 68);
  const message = buildCanonicalMessage(deviceHash16, tierFlags, issuedDays);
  const valid = crypto.verify(
    'sha256',
    message,
    {key: publicKeyPem, dsaEncoding: 'ieee-p1363'},
    signature64,
  );
  return {
    valid,
    tierFlags,
    issuedDays,
    issuedDateIso: new Date(EPOCH_UTC_MS + issuedDays * MS_PER_DAY)
      .toISOString()
      .slice(0, 10),
  };
}

function initKeys({force = false, outDir = DEFAULT_KEYS_DIR} = {}) {
  const privPath = path.join(outDir, 'aak-activation-private.pem');
  const pubPath = path.join(outDir, 'aak-activation-public.pem');

  if (!force && (fs.existsSync(privPath) || fs.existsSync(pubPath))) {
    throw new Error(
      `Key files already exist in ${outDir}. Pass --force to overwrite (existing activation codes would become invalid!).`,
    );
  }

  fs.mkdirSync(outDir, {recursive: true});
  const {privateKey, publicKey} = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: {type: 'spki', format: 'pem'},
    privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
  });

  fs.writeFileSync(privPath, privateKey, {encoding: 'utf8', mode: 0o600});
  fs.writeFileSync(pubPath, publicKey, {encoding: 'utf8'});

  const spkiDerBase64 = crypto
    .createPublicKey(publicKey)
    .export({type: 'spki', format: 'der'})
    .toString('base64');

  return {privPath, pubPath, spkiDerBase64};
}

function printPublicSpki(pubPath = DEFAULT_PUB_PATH) {
  const pem = fs.readFileSync(pubPath, 'utf8');
  return crypto
    .createPublicKey(pem)
    .export({type: 'spki', format: 'der'})
    .toString('base64');
}

function printUsage() {
  console.log(`AAK Stream Offline Activation Tool (Owner Use Only)

Usage:
  node tools/activation-cli/index.mjs init-keys [--force] [--out <dir>]
  node tools/activation-cli/index.mjs public-key [--pub <path>]
  node tools/activation-cli/index.mjs sign <REQUEST_CODE> [--key <private.pem>]
  node tools/activation-cli/index.mjs verify <REQUEST_CODE> <ACTIVATION_CODE> [--pub <public.pem>]
`);
}

function parseArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

const [, , command, ...rest] = process.argv;

try {
  if (!command || command === '--help' || command === '-h') {
    printUsage();
    process.exit(0);
  }

  if (command === 'init-keys') {
    const outDir = parseArgValue(rest, '--out') ?? DEFAULT_KEYS_DIR;
    const force = rest.includes('--force');
    const result = initKeys({force, outDir});
    console.log('Generated ECDSA P-256 owner keypair:');
    console.log(`  Private key (KEEP SECRET, NEVER SHARE): ${result.privPath}`);
    console.log(`  Public key PEM: ${result.pubPath}`);
    console.log(`  Public key SPKI Base64 (embed ONLY this in Kotlin):`);
    console.log(`  ${result.spkiDerBase64}`);
  } else if (command === 'public-key') {
    const pubPath = parseArgValue(rest, '--pub') ?? DEFAULT_PUB_PATH;
    console.log(printPublicSpki(pubPath));
  } else if (command === 'sign') {
    const requestCode = rest.find(arg => !arg.startsWith('--'));
    if (!requestCode) {
      throw new Error('Missing <REQUEST_CODE>');
    }
    const keyPath =
      parseArgValue(rest, '--key') ??
      process.env.AAK_ACTIVATION_PRIVATE_KEY ??
      DEFAULT_PRIV_PATH;
    const privPem = fs.readFileSync(keyPath, 'utf8');
    const activationCode = signRequestCode(requestCode, privPem);
    console.log(activationCode);
  } else if (command === 'verify') {
    const positional = rest.filter(arg => !arg.startsWith('--'));
    const [requestCode, activationCode] = positional;
    if (!requestCode || !activationCode) {
      throw new Error('Usage: verify <REQUEST_CODE> <ACTIVATION_CODE>');
    }
    const pubPath = parseArgValue(rest, '--pub') ?? DEFAULT_PUB_PATH;
    const pubPem = fs.readFileSync(pubPath, 'utf8');
    const res = verifyActivationCode(requestCode, activationCode, pubPem);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.valid ? 0 : 1);
  } else {
    throw new Error(`Unknown command: ${command}`);
  }
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
