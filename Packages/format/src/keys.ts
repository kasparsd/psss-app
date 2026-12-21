// Section 3: person, card, gid, key commitment.
import { eq, hex, label, u32 } from './bytes.ts';
import { CborError, cmap, decode, encode, isBytes, isMap, onlyKeys, type CMap } from './cbor.ts';
import { decodePoint, isSmallOrder } from './edwards.ts';
import { ed25519PublicFromSeed, hkdf, MLDSA65_PK_LEN, mldsa65PublicFromSeed, sha256 } from './prims.ts';
import * as xwing from './xwing.ts';

/** What a reader does with the thing that failed (section 9): discard it for good, let it wait for more records or a key,
 *  keep it and ignore it, or (outside the record pipeline: slots, wraps, files) reject it. */
export type Disposition = 'discard' | 'wait' | 'ignore' | 'reject';

export class FormatError extends Error {
  code: string;
  disposition: Disposition;
  constructor(code: string, disposition: Disposition = 'reject', detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.disposition = disposition;
  }
}

export interface Person {
  ps: Uint8Array;
  /** Ed25519 private seed */
  signSeed: Uint8Array;
  /** ML-DSA-65 private seed (draft 6) */
  pqSeed: Uint8Array;
  edPk: Uint8Array; // 32 bytes
  pqPk: Uint8Array; // 1,952 bytes
  /** the person's identifier: SHA-256 over the three public keys (3.1, draft 6), not a key itself */
  pid: Uint8Array;
  kemSeed: Uint8Array; // X-Wing private key (32-byte seed)
  kemPk: Uint8Array; // 1216 bytes
}

/** 3.1 (draft 6) pid = SHA-256("psss/v1/pid" || pk_ed25519 || pk_mldsa65 || kem_pk) */
export const pidOf = (edPk: Uint8Array, pqPk: Uint8Array, kemPk: Uint8Array): Uint8Array =>
  sha256(label('psss/v1/pid'), edPk, pqPk, kemPk);

/** 3.1 */
export function derivePerson(ps: Uint8Array): Person {
  if (ps.length !== 32) throw new FormatError('bad_person_secret');
  const none = new Uint8Array(0);
  const signSeed = hkdf(ps, none, label('psss/v1/person/sign'));
  const pqSeed = hkdf(ps, none, label('psss/v1/person/sign-pq'));
  const kemSeed = hkdf(ps, none, label('psss/v1/person/kem'));
  const edPk = ed25519PublicFromSeed(signSeed);
  const pqPk = mldsa65PublicFromSeed(pqSeed);
  const kemPk = xwing.publicKey(kemSeed);
  return { ps, signSeed, pqSeed, edPk, pqPk, pid: pidOf(edPk, pqPk, kemPk), kemSeed, kemPk };
}

/** 3.1 (draft 6) card = { 1: pk_ed25519, 2: pk_mldsa65, 3: kem_pk }. Not signed: it is checked by hash against the pid it is offered for. */
export function makeCard(p: Person): CMap {
  return cmap([[1, p.edPk], [2, p.pqPk], [3, p.kemPk]]);
}

export interface Card { pid: Uint8Array; edPk: Uint8Array; pqPk: Uint8Array; kemPk: Uint8Array }

/** Shape only (used when reading a record: step 2). */
export function cardShape(v: unknown): CMap {
  if (!isMap(v)) throw new CborError('bad_card');
  onlyKeys(v, [1, 2, 3], [1, 2, 3], 'card');
  if (!isBytes(v.get(1), 32) || !isBytes(v.get(2), MLDSA65_PK_LEN) || !isBytes(v.get(3), xwing.PK_LEN)) throw new CborError('bad_card');
  return v;
}

/** Shape, and an Ed25519 key that section 1.2 accepts. The card's pid is the hash of its keys: a card names no pid of its own. */
export function verifyCard(v: unknown): Card {
  const m = cardShape(v);
  const edPk = m.get(1) as Uint8Array, pqPk = m.get(2) as Uint8Array, kemPk = m.get(3) as Uint8Array;
  const pt = decodePoint(edPk);
  if (!pt) throw new FormatError('bad_card_key', 'reject', 'bad_public_key');
  if (isSmallOrder(pt)) throw new FormatError('bad_card_key', 'reject', 'small_order_public_key');
  return { pid: pidOf(edPk, pqPk, kemPk), edPk, pqPk, kemPk };
}

/** The card of a person this device holds the secret of. */
export const cardOf = (p: Person): Card => ({ pid: p.pid, edPk: p.edPk, pqPk: p.pqPk, kemPk: p.kemPk });

export const cardBytes = (p: Person): Uint8Array => encode(makeCard(p));
export const verifyCardBytes = (b: Uint8Array): Card => verifyCard(decode(b));

/** The cards a reader holds, by pid (9, draft 6). A card is taken from any record the reader has opened and is trusted for nothing
 *  but verifying the signatures of the pid it hashes to, so a card from a record that is later discarded does no harm. */
export class CardBook {
  private byPid = new Map<string, Card>();
  /** true when the card was new */
  add(card: Card): boolean {
    const k = hex(card.pid);
    if (this.byPid.has(k)) return false;
    this.byPid.set(k, card);
    return true;
  }
  get(pid: Uint8Array): Card | undefined { return this.byPid.get(hex(pid)); }
  get size(): number { return this.byPid.size; }
}

/** 3.3 (draft 4) gid = SHA-256("psss/v1/gid" || creator_pid || genesis_nonce || SHA-256("psss/v1/gid-key" || K_0) || u32(min_reader)) */
export const gidOf = (creatorPid: Uint8Array, genesisNonce: Uint8Array, k0: Uint8Array, minReader: number): Uint8Array =>
  sha256(label('psss/v1/gid'), creatorPid, genesisNonce, sha256(label('psss/v1/gid-key'), k0), u32(minReader));

/** 3.3 commit(e) = SHA-256("psss/v1/key-commit" || gid || u32(e) || K_e) */
export const commitOf = (gid: Uint8Array, epoch: number, key: Uint8Array): Uint8Array =>
  sha256(label('psss/v1/key-commit'), gid, u32(epoch), key);

export { eq };
