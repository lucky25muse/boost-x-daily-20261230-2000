// boost-x-daily-20261230-2000 entry manifest checker.
//
// The entry itself is four X quote posts; this program guards the list
// that names them. It reads POSTS.json, accepts only canonical
// @lucky25muse status addresses in posting order, and copies the
// manifest into the output directory unchanged.
//
// Local run:
//   mkdir -p out
//   MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ACCOUNT = 'lucky25muse';
// The bounty allows up to four posts; fewer is fine, more is refused.
const LIMIT = 4;

function fail(message: string): never {
  console.error(`POSTS.json rejected: ${message}`);
  process.exit(1);
}

// Extract the status id, checking each part of the address on its own
// so a bad scheme, host, handle or trailing query is caught by name.
function parseStatusId(address: unknown): bigint {
  if (typeof address !== 'string') fail('every post must be a string address');
  let parsed: URL;
  try {
    parsed = new URL(address);
  } catch {
    fail(`not a parseable address: ${address}`);
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'x.com') {
    fail(`address must live on https://x.com: ${address}`);
  }
  if (parsed.search !== '' || parsed.hash !== '') {
    fail(`address must not carry a query or fragment: ${address}`);
  }
  // Canonical form only: no trailing slash, no percent-encoded tricks,
  // so the manifest names each post exactly one way.
  if (address !== `https://x.com${parsed.pathname}` || parsed.pathname.endsWith('/')) {
    fail(`address must be in canonical form: ${address}`);
  }
  const segments = parsed.pathname.split('/').filter((s) => s.length > 0);
  if (segments.length !== 3 || segments[0] !== ACCOUNT || segments[1] !== 'status') {
    fail(`address must be /${ACCOUNT}/status/<id>: ${address}`);
  }
  if (!/^\d{10,25}$/.test(segments[2])) {
    fail(`status id must be 10-25 digits: ${address}`);
  }
  return BigInt(segments[2]);
}

const raw = readFileSync(join(botDir, 'POSTS.json'), 'utf8');

let manifest: unknown;
try {
  manifest = JSON.parse(raw);
} catch {
  fail('manifest is not valid JSON');
}
if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
  fail('manifest must be a JSON object');
}
const keys = Object.keys(manifest);
if (keys.length !== 1 || keys[0] !== 'posts') {
  fail(`manifest must hold exactly one key, "posts" (found: ${keys.join(', ') || 'none'})`);
}

const posts = (manifest as { posts: unknown }).posts;
if (!Array.isArray(posts) || posts.length === 0 || posts.length > LIMIT) {
  fail(`posts must list 1 to ${LIMIT} addresses`);
}

const ids = posts.map(parseStatusId);
if (new Set(ids.map(String)).size !== ids.length) {
  fail('the same post appears more than once');
}
// X ids increase with time, so posting order means strictly ascending.
for (let i = 1; i < ids.length; i += 1) {
  if (ids[i] <= ids[i - 1]) fail(`posts out of chronological order at position ${i + 1}`);
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'POSTS.json'), raw);
console.log(`ok: ${ids.length} post(s) validated, manifest copied to ${outputDir}`);
