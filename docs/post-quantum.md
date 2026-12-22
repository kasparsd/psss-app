# Post-quantum signatures: decisions, roadmap and progress

The one place for why the Psss format signs every record twice, what was decided, what is done and what is left. The bytes are in [format-spec](format-spec.md) (draft 6); the design story and the exposure table are in [vault format](format.md#post-quantum-signatures-draft-6-2026-12-21). Update this file in place as the work moves.

**Status, 2026-12-22.** Node reference implementation, vectors, spec and the review fixes are done (PR #1, draft), and the owner confirmed dual signatures on every record. Gate B2 (CryptoKit) and the Swift port are not done and need a Mac.

Greenfield: the format is unreleased and not in the app, so nothing here accounts for migration or compatibility. There is no algorithm negotiation and no in-place switch: a later algorithm change is a new format version and a new vault, which is why the choice is made now.

## Why

- Signatures sit inside the encryption, so storage providers gain nothing from a forgery. Whoever holds an epoch key does: a view-only member forging a writer, a writer forging a manager, and above all a **removed person**, who keeps every key up to their removal.
- Section 5 of the spec accepts a content record whose `mhead` is any record on the accepted membership chain, old ones included. With a forged signature a removed person could write in an old epoch, under a current member's `pid`, with today's clock, and win the field merge: a changed password or phishing address in a shared login.
- Signatures are not harvest-now-decrypt-later, but a vault made in 2027 with Ed25519 alone stays forgeable by every former member for as long as it exists, and fixing that later means a new vault for every family.
- Key wrapping is already hybrid (X-Wing, ML-KEM-768 with X25519). Signatures were the one asymmetric primitive with a single foundation.
- Background only: `wpelevator/tug` pull request 164 moved a certificate authority to ML-DSA-65. Its lessons that apply: stay hybrid, prefer different foundations, keep identity algorithm-neutral, weigh cost against use.

## Outcomes and how they are measured

| # | Outcome | Check | State |
| --- | --- | --- | --- |
| 1 | No primitive family is a single point of failure for signing or wrapping | Exposure table in `format.md`, residual risk stated | Done (needs the corrections in finding F6) |
| 2 | A view-only or former member cannot forge with one algorithm broken | Vectors with each signature wrong in turn | Done for the Node side; more vectors wanted (F3, F4) |
| 3 | Cost known and acceptable | Bytes per record, verify time, 20,000-record fold, AutoFill extension signing | Measured except the extension (needs a Mac) |
| 4 | Swift and Node agree | Every vector verifies in both, each signs for the other | Open (needs the port) |
| 5 | A reviewer can follow it | Spec section 1 chooses algorithms, section 11 lists reviewer questions | Done |
| 6 | No claim outruns the facts | No "post-quantum" product copy until iCloud Keychain sync is known | Holds |

### Measured (Node 24.24, OpenSSL 3.5, 2026-12-21)

- Sealed record: 3,672 to 3,928 bytes for small changes (draft 5: about 600, from the padding rule).
- ML-DSA-65: sign about 0.78 ms, verify about 0.15 ms, key derivation about 0.16 ms. The pure-JavaScript Ed25519 check (1.4 ms) still dominates.
- 2,000 records open and verify in 4.2 s (2.1 ms each); about 42 s projected for 20,000.
- Vectors grew from about 4.5 MB to 13 MB; the signature table is 1.7 MB.
- Not measured: the AutoFill extension (it signs the records it writes, spec 3.2): key derivation, signing time and peak memory on the oldest supported phone.

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | **Yes, confirmed by the owner 2026-12-22.** Every record carries Ed25519 and ML-DSA-65 signatures, both required, on every record kind. Go/no-go: gate B2 passes and the AutoFill extension can sign comfortably on an iPhone 11; if either fails, draft 7 with Ed25519 only and the epoch-clock rule. | Two foundations (curve and lattice) close the former-member and view-only forgery cases. The forgery target is content (a changed password or URL), so ML-DSA on authority records only, or one signature per checkpoint, leaves the main hole open; dropping Ed25519 saves 64 bytes and the second foundation. The benefit is thin today (members from each other, not from storage; none for a single-user vault) and is insurance bought while it costs no migration |
| D2 | **No** ML-DSA-87 or SLH-DSA in version 1. A hash-based signature for authority records is a reviewer question (spec 11). | A lattice break hits both ML-DSA levels; the purge request is writable by any writer, so "authority records" was the wrong list |
| D3 | **Yes.** `pid = SHA-256("psss/v1/pid" \|\| pk_ed \|\| pk_pq \|\| kem_pk)`; the card is the three keys, unsigned, checked by hash, taken from any record that opens. | Without a hashed `pid` an Ed25519 break could swap in an attacker's ML-DSA key |
| D4 | **No.** Keep the 20-byte recovery kit. | 160 bits is about 80 bits under Grover; a longer kit costs people 16 more characters |
| D5 | **Yes.** Signatures exclude the salt; the salt is derived from the body including the signatures. Hedged signing. | A second seal gets another salt and no nonce reuse; sealing twice is only a fork of the writer's chain |
| D6 | Moved to the invitation design (spec section 10): consider mixing the one-time invitation secret into the first group-key wrap. | Needs the unwritten invitation exchange |
| D7 | Moved to the outside reviewer (spec 11): key commitment. | Not a quantum question |

## Gate B2: CryptoKit must derive the same ML-DSA-65 key from a seed

Every device derives its keys from the 32-byte person secret, so CryptoKit on iOS 26 and macOS 26 must build an ML-DSA-65 key from a 32-byte seed (FIPS 204 `KeyGen_internal`) and give the same public key as Node. Unverified; no Mac was reachable. Steps: derive from `vectors/person.json` `mldsa/keygen`, compare byte for byte, sign each way, record the result in [development](development.md).

**If it fails** the format changes, not just a switch. The `pid` hash includes the ML-DSA public key, so every fallback is a new draft:

- **Fallback A (untested, for the reviewer to judge):** Ed25519 only, and a rule that holds a record sealed under epoch `e` whose `wall_ms` is later than that of the epoch `e + 1` record on the accepted chain. It narrows the backdating hole and does not close it. Needs a new draft (7) that removes the ML-DSA key from `pid`.
- **Fallback B:** store a separately generated ML-DSA key beside the person secret in every slot and keychain item. A different design with its own recovery cost; consider only if the spike shows a platform path for it.

## Roadmap and progress

1. **Gate**
   - [ ] Spike B2 on a Mac 26 (above). Owner: the Mac agent.
   - [ ] If it fails, pick a fallback and write draft 7 before any Swift work.
2. **Specification (draft 6)**: all done, 2026-12-21: sections 1, 1.2, 3.1, 4.1, 4.3, 9, 11, 12 and `format.md`; 6.4 wording updated. Open: section 10 note for D6; the sections still describing draft 5 (finding F8).
3. **Node reference (`Packages/format`, `Packages/vault`)**
   - [x] ML-DSA through `node:crypto`; person, card, record, membership and fold changes; two-pass reader; vault wiring.
   - [x] Vectors: each signature wrong in turn, both zero, moved header, salt order, `no_card`, second signature gives a new salt, card with a bad key.
   - [x] Measured (above).
   - [ ] Capability probe and a plain error where ML-DSA is missing (Node before 24.19).
   - [x] Review fixes F1 to F9 (2026-12-22).
4. **Swift core (`App/Core/Format`) and tools** (needs a Mac, blocked by the gate)
   - [ ] Same changes; every vector both ways; each side signs for the other.
   - [ ] Measure AutoFill extension signing on the oldest supported phone (iPhone 11, iOS 26).
   - [ ] `psss doctor` line for ML-DSA capability, after `doctor` exists (roadmap item 6).
   - [ ] Update `Tests/Format/main.swift`; `scripts/test-format-swift.sh` and `scripts/test-format-interop.sh` fail until then.
5. **Close out**
   - [ ] Fold what remains into `format-spec.md`, `format.md` and `development.md`, and reduce this file to a short decision record.

## Review findings still open (PR #1 review, 2026-12-22)

| # | Severity | Finding | State |
| --- | --- | --- | --- |
| F1 | should-fix | `parseCache` in `vault.ts` is never evicted: a waiting record keeps its decrypted body (up to 1 MiB) | Done: ids not touched by a load are dropped |
| F2 | should-fix | The vault's re-pass loop re-walks every file up to 16 times, and a card chain more than 15 deep in reverse order leaves records falsely waiting. Parse once, harvest cards, then verify, as `openMany` does | Done: cards are harvested from every record before verification; the 16-pass loop remains only for keys |
| F3 | should-fix | ML-DSA strictness vectors: unsorted hint indices, nonzero padding, out-of-range z. Needed before the port, since CryptoKit's strictness is untested. The Ed25519 cofactor question (spec 11) matters more for the same reason | Done: strict-hint and z-range vectors added; the Ed25519 cofactor question stays open (spec 11) |
| F4 | should-fix | Vectors: a well-formed Ed25519 signature with a flipped bit; a valid ML-DSA signature over the wrong message; a signature under the other algorithm's label; a signature grafted from another record of the same author | Done |
| F5 | should-fix | `no_card` shares `waiting_for_membership` with "mhead not seen", and the vault and CLI copy disagree (`vault.ts` and `cli/src/vault-service.ts`). A stranger who plants their own card in a self-signed member record is reported `unauthorized_author`, one who does not waits forever. Give `no_card` its own code and plain copy and let `verify` show it apart from ordinary lag | Done: `unknown_author` has its own code and copy; a stranger who plants a card is still `unauthorized_author` (a known author who may not write), one with no card waits and is shown as unknown |
| F6 | should-fix | Threat-model wording: `format.md` says a post-quantum break lets someone "who can write to storage" forge. Records are sealed under the group key, so only a holder of that key can. State that, and write down why per-record dual signing beats ML-DSA on authority records only, or one signature per checkpoint. A 1,000-item KeePass import is about 4 MB as 1,000 records; consider checkpoints for imports | Done: wording fixed and the owner confirmed D1 on 2026-12-22 (see D1) |
| F7 | should-fix | Fallback wording: spec 11 and `format.md` said "Ed25519 only plus an epoch-clock rule", which is a different format. Now stated as Fallback A and B above | Done |
| F8 | should-fix | Stale draft 5 text: `docs/cli.md` ("against spec draft 5"), `format.md` (the status and test counts, the same-body vector note, the long table row on sealing twice), `docs/architecture.md` (Ed25519 only), `format-spec.md` 4.4 ("never seals a body twice") and the 2026-11-23 change bullet, the README row for `bad_signature_encoding` | Done |
| F9 | nit | `gatherSegments` and `readGroupLog` take `seq` from unverified parses (tests only today); `targetPid` rehashes a card on every call | Done (`targetPid` memoised; the folder `seq` comes from an unverified parse and is only an ordering hint, the record is still verified) |

Findings from the first review (Opus, 2026-12-21) were resolved in the draft: the reader order (B1), the gate (B2), D2, D4, D6 and D7 dropped or moved, the salt redesign, the strictness item, and the size correction.

## Open questions

- Does CryptoKit expose ML-DSA-65 with seed import on iOS 26 and macOS 26 (the gate)?
- Which runtimes can the command line rely on for ML-DSA? Only Node 24.19 and later is known; a standalone binary is untested.
- Was the decision gate of 2026-12-20 recorded in the roadmap?
- Is iCloud Keychain sync post-quantum? It affects what may be claimed (outcome 6), not the format.
