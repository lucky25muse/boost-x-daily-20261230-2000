// Manifest guard for the 2026-12-30 boost round.
//
// POSTS.json lists the quote posts that make up the entry. This
// program is the bouncer at the door: it lets through only a short
// list of well-formed status links from the entrant's own account,
// in the order they were posted, and hands the file on untouched.
//
// Run it by hand with:
//   MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sourceDir = process.env.MAKEFUN_BOT_DIR || '/bot';
const sinkDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const HANDLE = 'lucky25muse';
const MAX_POSTS = 4;

class Reject extends Error {}

function reject(why: string): never {
  throw new Reject(why);
}

// One address in, its numeric id out. Every piece is inspected on
// its own so the error can say which piece was wrong.
function idOf(address: unknown): bigint {
  if (typeof address !== 'string') reject('a post entry is not text');
  const m = /^https:\/\/x\.com\/([^/]+)\/status\/(\d+)$/.exec(address);
  if (!m) reject(`not a plain status address: ${address}`);
  if (m[1] !== HANDLE) reject(`post is not by @${HANDLE}: ${address}`);
  if (m[2].length < 10 || m[2].length > 25) {
    reject(`status id has an odd length: ${address}`);
  }
  return BigInt(m[2]);
}

function main(): void {
  const text = readFileSync(join(sourceDir, 'POSTS.json'), 'utf8');
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    reject('POSTS.json does not parse');
  }
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) {
    reject('POSTS.json should hold one object');
  }
  const fields = Object.keys(doc);
  if (fields.length !== 1 || fields[0] !== 'posts') {
    reject(`expected only a "posts" field, saw: ${fields.join(', ')}`);
  }
  const list = (doc as { posts: unknown }).posts;
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_POSTS) {
    reject(`posts should hold between 1 and ${MAX_POSTS} addresses`);
  }
  // Blank or padded entries would slip past a looser reader; the
  // address pattern already refuses them, and this names the fault.
  list.forEach((entry, i) => {
    if (typeof entry === 'string' && entry.trim() !== entry) {
      reject(`post ${i + 1} has stray whitespace around it`);
    }
  });
  const ids = list.map(idOf);
  const distinct = new Set(ids.map((v) => v.toString()));
  if (distinct.size !== ids.length) reject('a post is listed twice');
  ids.forEach((id, i) => {
    if (i > 0 && id <= ids[i - 1]) {
      reject(`posts fall out of posting order at item ${i + 1}`);
    }
  });
  mkdirSync(sinkDir, { recursive: true });
  writeFileSync(join(sinkDir, 'POSTS.json'), text);
  console.log(`accepted ${ids.length} post(s); manifest copied onwards`);
}

try {
  main();
} catch (err) {
  if (err instanceof Reject) {
    console.error(`manifest refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
