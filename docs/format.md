# Vault format: a record log in place of a single file

**Status: adopted by the owner on 2026-11-23 and, since 2026-11-24, planned as phase 2. Not built into the app.** Version 1.0 keeps a KeePass (KDBX) file as the source of truth, as a replacement for Strongbox with a vault in iCloud Drive; see [two phases](roadmap.md#two-phases-owner-2026-11-24). This format is what a vault becomes when its owner chooses to move it, and from then on KDBX is import and export for that vault. Today's build stores KDBX, and [vaults](vaults.md) describes that build. One narrower decision in the [table below](#decisions-for-the-owner) is still open: the age envelope.

## Moving a vault to this format (phase 2)

Decided by the owner on 2026-11-24. Not designed in detail and not built.

- **One tap, the person's choice.** The app offers the move; nothing is moved without asking, and a KeePass vault keeps working for a person who never takes it.
- **What the move does.** It reads the whole KeePass vault (items, fields, history, previous passwords, attachments, Recently Deleted) and writes it as the first records of a new vault in this format, using the import mapping in [items](items.md). It creates the person's key, and turns on sync through iCloud and the ability to share groups with family.
- **One direction.** The KeePass file is left as it was at the moment of the move and is no longer updated. A KeePass copy of the whole vault can be exported at any time, which is the way back.
- **No two-way bridge.** A KeePass file and a record log are never kept in step continuously. KDBX merges whole entries by modification time; this format merges field by field with its own clock, deletions and history. Rules for every edit, delete and conflict in both directions would be a second sync engine, and any mismatch would show as lost or resurrected data.
- **Every device moves together.** After the move the other devices must stop writing the KeePass file. How the app tells a device that still has the old file open, and what it does with edits made there after the move, is to be designed.
- **Unlocking changes.** A KeePass vault is opened by a vault password; this format needs none at creation and keeps the person's key in iCloud Keychain by default. The move is where a person meets that change, so the screen has to say who holds the key afterwards.
- **To do before building:** a mock of the move, with the normal case, a failure part-way and the state of a second device, approved by the owner; and a test that moves a vault and exports it back to KDBX with nothing lost that KDBX can hold.

## Why it changed

The person Psss is for lives in Apple's ecosystem and expects what Apple Passwords gives: every device up to date without thinking, and a family that shares some logins. A KDBX vault is one mutable file, and most of the hard problems in [vaults](vaults.md) come from that single fact.

- **Sync.** Two devices that write one file produce conflicting versions. The whole of [sync and merge design](vaults.md#sync-and-merge-design-2026-11-23) exists to reconcile them, and it depends on iCloud Drive behaviour that Apple's forums report as unreliable.
- **Sharing.** A KDBX file has one key. The [family design](vaults.md#family-sharing-and-remote-storage-design-2026-11-23) adds a sidecar of wrapped keys, but anyone with the key can write, there is no read-only role, and removing a person means re-encrypting the file.
- **Cost of a write.** Every change rewrites and re-uploads the whole file, attachments included.
- **Changing the vault password** re-encrypts everything, and rollback copies must be re-keyed too.

The earlier decision said to reopen only for an existing, proven alternative that clearly beats KDBX. None exists (see [options](#options-considered)). What was adopted is a new format built only from standard, proven primitives. That is a weaker claim than “proven”, and the review it needs is listed under [costs](#costs-and-risks).

## Requirements

1. **Sync without conflicts.** Edits made on two offline devices merge on their own, field by field. Nobody is asked which file to keep.
2. **Sharing with real membership.** Each person has their own key. Adding or removing someone never means sharing or changing a password.
3. **Untrusted storage.** iCloud, a file server or a self-hosted machine holds ciphertext only and cannot forge or silently change a record.
4. **One format, any transport.** The same vault works in CloudKit, in a plain folder (iCloud Drive, Syncthing, Nextcloud, a USB stick) and behind a minimal server.
5. **Cheap for the AutoFill extension.** Small reads, no password hashing, low memory.
6. **Recovery.** The Apple Account by default, and optionally a vault password, a printed recovery kit and approval from another device.
7. **Implementable anywhere.** Standard primitives only, a specification of a few pages, published test vectors and a reference command-line tool for macOS, Windows and Linux.
8. **A way out.** A KDBX copy can always be exported, and KDBX files can always be imported.
9. **Open.** The format and the sync protocol are published and free to implement.

## Options considered

| Option | Verdict |
| --- | --- |
| KDBX with entry-level merge (the current plan) | Works for one person. Sharing means one shared key, no read-only role, no cheap removal, whole-file writes, and a merge that depends on iCloud Drive file versions. |
| KDBX with KeeShare (KeePassXC) | Exports a group to a second file with its own shared password. The same limits, twice. |
| CloudKit records and `CKShare` as the format | The best Apple experience and the least work. The vault would exist only inside Apple's database: no Windows, no Linux, no self-hosting, no open format. |
| Bitwarden's protocol (self-hosted with Vaultwarden) | Open and proven, with per-item keys and organizations. It requires a server and an account, and has no iCloud path. |
| A file per entry, as in `pass` with age | Closest in spirit. Files are mutable, so conflicts remain; file names leak; nothing is signed, so storage can swap entries. |
| MLS (RFC 9420) for group keys, or a general CRDT library | Far more machinery than a household of under ten people needs. Wrapping one key per member is enough. |
| **A log of immutable records (adopted)** | Meets every requirement above. The cost is owning a protocol. |

## The idea

**A vault is a growing set of small, immutable, encrypted, signed records.** A record is written once and never changed. Two devices never write the same record, so no storage service can produce a conflict. Syncing is taking the union of two sets of records, in any order, over any transport. The current state of the vault is computed from the records, the same way on every device.

Everything else follows from that.

## Vaults and groups

Asked for by the owner on 2026-11-23, reversing “sharing is per vault, not per item”: a person should not need a second vault to share with a partner or children. They put items into a shared group, as in Apple Passwords.

- **A group is the unit that has a key and members.** Everything this document says about a vault's key, epochs, membership chain and locations is true of a group. The word “vault” in the sections below means that keyed unit.
- **A person's vault is every group they belong to, shown as one list.** It always holds one group that only they belong to, which the app calls “Only Me”. Family, Kids or Work are further groups, each shared with whoever is in it. Search, AutoFill and Recently Deleted span all of them.
- **An item is in exactly one group.** Sharing an item is moving it into a group. “Share with Jordan” on one item is a shortcut: it moves the item into the group whose members are exactly the chosen people, and makes that group if there is none. There are no copies that drift.
- **Moving an item carries its current fields, not its past.** Previous passwords stay behind in the group it left. Moving an item out of a shared group does not take back what its members already saw, and the app says so.
- **Groups are flat.** Folders or tags inside a group are for tidying and never change who can see an item. Nested groups with inherited access are not built: “who can see this?” must have one short answer.
- **Not chosen: a key and member list per item.** It multiplies wrapped keys and removals by the number of items and makes an item's audience impossible to see at a glance. A group of one item gives the same result when it is really wanted.
- **Children.** A child's own logins live in a group shared with their parents, which is also how a parent recovers them.
- **Storage.** Each group is its own set of records: a CloudKit zone with a `CKShare` when it has other members, or a subfolder in a folder location. A shared group has to be kept somewhere every member can reach.

## Records

Every change is one record. Its plaintext holds:

- the vault id and the key epoch (see [membership](#membership-and-revocation)),
- the author's device id and that device's sequence number,
- the hash of that device's previous record, which chains each device's records together,
- a hybrid logical clock (wall time plus a counter, so order survives a wrong clock),
- the kind of change and its content: fields set or cleared on one item, an item moved to Recently Deleted or restored, a membership change, a checkpoint,
- two signatures by the author over all of the above, Ed25519 and ML-DSA-65, both required (draft 6, 2026-12-21). The keys are the person's, held by each of their devices; the [specification](format-spec.md#31-person) says why it is not a key per device, and the review of 2026-11-23 questions that.

The record is serialized in deterministic CBOR (RFC 8949, section 4.2), padded to a size bucket and sealed with one AEAD under a key derived for that record. Its id is the SHA-256 of the sealed bytes. The signature is inside the encryption, so storage cannot read who wrote a record from the record itself. A folder location still shows it: file paths carry person and device identifiers, and the [specification](format-spec.md#11-known-weaknesses-to-put-to-the-reviewer) lists that as a weakness to fix.

**Merging.** The state of an item is the fold of its records in clock order.

- Changes to different fields of one item both apply.
- Changes to the same field: the later clock wins, with the device id as tie-break, and the losing value stays in the item's history. Nobody is prompted.
- Fields that must not be half-merged travel in one record and win or lose together: the one-time code's settings, a passkey's five fields, a card number with its expiry. This is the unit rule already written in [vaults](vaults.md#the-merge).
- An edit against a delete: the item is kept and shown, as the approved principle says nothing is deleted outright.

**What the log gives.** Previous passwords, Recently Deleted, restore and undo are all reads of the log, and the conflict screen is no longer needed. Past a checkpoint, history is what the checkpoint carries: from draft 3 of the specification a checkpoint holds earlier values of a field as well as the current one, and the item schema will say how many previous passwords are kept.

**Checkpoints and permanent delete.** A checkpoint record carries the folded state up to a stated position in each device's chain. Records it covers can then be removed from storage. This keeps the log small and is how a confirmed permanent delete actually removes a secret. A device that was offline simply adds its newer records on top.

**Attachments** are split into chunks, each sealed and named by its hash, stored beside the records and fetched when opened. A record refers to them by hash and key.

## Keys

Three layers, and one operation throughout: wrap a 32-byte key to a recipient.

```
unlock secret   iCloud Keychain · device key · vault password (Argon2id) · recovery kit
  └─ person key      one per person, wrapped once per unlock secret
       └─ vault key      one per vault and epoch, wrapped once per member
            └─ record key    derived per record with HKDF
```

- **Unlocking** needs no password hashing, which is what lets the AutoFill extension open the vault. Where the person secret sits on a device is not settled: an item that syncs through iCloud Keychain cannot, as far as is known, be bound to Face ID or Touch ID the way today's device-only key is, so the working design is a synced copy for reaching new devices and a device-only key behind biometrics that guards the local index. This needs a spike (S6) before anything relies on it.
- **Changing the vault password** rewrites one wrapped key. Nothing is re-encrypted.
- **iCloud Keychain holds the person key by default on Apple devices** (asked for by the owner, 2026-11-23). It is one more wrapped copy, so the format does not depend on it. A new device on the same Apple Account has the key as soon as the keychain arrives, with no approval step and nothing to type. Protection is then exactly that of Apple Passwords: the Apple Account, the device passcode and Apple's own recovery. Without iCloud Keychain, and on Windows and Linux, a device is let in by approving it on one that is already in, or with the vault password or recovery kit.
- **A vault password and a recovery kit are optional,** under Advanced. They matter to someone who wants a way in that does not go through their Apple Account: a non-Apple device, a backup kept elsewhere, or losing the account itself. A kit alone does not survive losing the Apple Account, because the iCloud copy of the vault goes with the account: it has to be paired with a copy somewhere else, on a device, in a folder or server location, or in a backup file. The app says so once, plainly, and does not nag.
- **Recovery** adds more wrapped copies of the person key: a printed kit, which belongs to the person and not to a group. Splitting a key between several holders (Shamir shares, “two of three”) was dropped by the owner on 2026-11-23: each person's key comes back through their own Apple Account, and another manager can let a member back into a group. The remaining risk is a group with one manager who loses their account, and the answer is a second manager.

**Primitives, fixed per format version with no negotiation:** HPKE (RFC 9180) for wrapping to a public key, Argon2id for the password, HKDF-SHA256, ChaCha20-Poly1305, Ed25519 together with ML-DSA-65 for signatures, SHA-256. All but Argon2id are in CryptoKit, libsodium and the common libraries on every platform. A new algorithm means a new format version, not an option flag.

## Membership and revocation

A vault begins with a genesis record signed by its creator. The vault id is the hash of that record. Membership changes are records too, each signed by an owner, forming a chain back to genesis that every client verifies.

- **Roles:** owner, member (reads and writes) and reader. Storage cannot enforce who writes, so clients do: a record signed by someone the chain does not allow to write is ignored by everyone. This gives the read-only role that KDBX could not, which suits a child's access to the Family vault.
- **Adding a person** wraps the current vault key to their public key. They can read the vault's history. The invitation is made in person with a code and a short fingerprint, as already designed; the code carries a one-time secret, so the storage provider cannot put its own key in the middle.
- **Removing a person** starts a new epoch: a new vault key, wrapped to those who remain, with the earlier epoch keys sealed under it. New records use the new key.
- **The unit of sharing is a group,** see [vaults and groups](#vaults-and-groups).

## Transports

The specification defines records. A transport needs only three operations: list what is new, get, and put if absent. It never needs to understand a record.

- **CloudKit, the default on Apple devices.** One zone per group and one `CKRecord` per record. Change tokens fetch only what is new, and push notifications make it prompt. A group shared with other people is that zone with a `CKShare`, in the private database of the person who made it. CloudKit's permissions are a convenience; the cryptography is the security boundary. How the list of people on the share is kept equal to the group's members is not yet specified.
- **A folder.** Each device appends to its own segment files and seals them at a size limit, so no file ever has two writers. This works in iCloud Drive, Syncthing, Nextcloud, Dropbox or on a USB stick, with no code specific to any of them.
- **A server.** Three endpoints over any blob store. Psss defines it and never hosts it. WebDAV and S3-compatible storage can also serve as the folder transport directly.
- **Bridging.** A client connected to two transports for one vault joins them, because merging is union. A Mac can keep a CloudKit vault and a folder on a home server in step, and a Windows or Linux client reads the folder.

**The local cache.** Each device keeps the folded state in a local index outside the format, protected by the device key. The app and the AutoFill extension read the index. The extension never reads the log and never syncs.

## What a person sees: locations, backup and self-hosting

**Approved by the owner on 2026-11-23 with the three mock pages in `Design/Mocks/`, and not built.** The words “record”, “log”, “CloudKit” and “transport” never appear in the app; a person sees a vault, its groups and the places it is kept.

**A vault has one or more locations.** Each location holds the same vault, and Psss keeps them in step.

| Location | What it is | Where the person can see it |
| --- | --- | --- |
| This device | Always present. What the app and AutoFill read. | Nowhere outside Psss |
| iCloud | The default when the device is signed in. Psss's own private space in the person's iCloud (a CloudKit zone). | Not in the Files app. In Settings, under the Apple Account's iCloud storage, listed as Psss |
| A folder | Any folder the person picks: iCloud Drive, an external disk, a network share, a folder another tool syncs. The vault is a folder named after it, such as `Personal.psss`, full of unreadable files. | In Files and Finder, where it can be moved or copied whole |
| A server | A WebDAV address, an S3-compatible bucket or the small Psss endpoint, with an address and a credential. | Wherever the person runs it |

- **Onboarding.** Create a vault asks for a name, shows where it will be kept (“On this iPhone and in your iCloud”, with a switch for iCloud) and turns on Face ID or Touch ID. Nothing asks for a password, a recovery kit, a location, a format or a file. With iCloud off, the vault is on this device only and the app offers a recovery kit, because nothing else could bring it back.
- **A second device.** On the same Apple Account with iCloud Keychain, the vault is simply there after Face ID or Touch ID. Otherwise the device is approved from one that already has the vault, or opened with the vault password or recovery kit.
- **Is a single file possible?** Not as a place the vault lives: one file that several devices rewrite is the problem this format removes. A single file is a backup or an export.
- **Backup.** “Save a Backup Copy” writes everything, with its history, as one encrypted file. On a device that has the person's key it opens by itself; for anywhere else the person sets a password for that file when saving it, or uses the vault password or recovery kit if they made one. “Export as KeePass File” writes a `.kdbx` for other apps. Restoring a backup into the vault it came from merges and never overwrites, because merging is union; it can also be opened as a separate new vault.
- **A second location is a live copy, not a backup.** It follows every change, deletions included. The backup copy is the point-in-time one.
- **Several of everything.** One vault with any number of groups, each shared with different people. One vault in several locations and on any number of devices. Separate vaults remain possible and are no longer needed for sharing.
- **Self-hosting, in three steps of effort.** No server at all: a folder on a home server or a disk, synced by whatever the person already uses. Standard storage: WebDAV or an S3-compatible bucket. The Psss endpoint: three operations that anyone can run from the published specification and reference server. Psss never hosts any of them, and all three hold only unreadable data.

To verify before building: whether a `.psss` folder can show as a single item in Files and Finder (a package) and still sync as a folder in iCloud Drive. Also: an app cannot ask the system whether iCloud Keychain is on, so how Psss tells “the key has not arrived yet” from “it never will” needs a spike.

### Approved with the mocks (2026-11-23)

The mock pages hold the frames, the rejected alternatives and the reasons. The decisions:

- **Creating a vault.** iCloud is on by default when the device is signed in, and that one switch is the only storage choice. Create Vault always succeeds on the device, also offline or without iCloud, and then states the risk and the fix. A recovery kit is offered at creation only when nothing else could bring the key back (iCloud or iCloud Keychain off); otherwise it is a quiet row under Advanced with no reminder.
- **A second device.** With the key synced it just opens. Otherwise there is a waiting state, then “Let In from Another Device” (a code typed on the device that already has the vault, valid for 10 minutes) or the recovery kit. Fallback screens show no device names, and the vault's name only once the key has arrived.
- **Words.** “Vault”, “group”, “Kept in”, “location”, “backup copy”, “KeePass file”, “recovery kit”. “iCloud Keychain” appears only where it is explained. “Up to date” and “Behind” have one meaning each, and Behind says what Psss cannot know.
- **Locations.** They belong to a device, not to the vault. Add a Location is in the vault's details under Setup, never on the main path. A second location is described as a live copy where it is added. A single file is never a location. A server has one Address field and can be added only after Test Connection passes. Removing a location never deletes what is in it.
- **Backup.** Manual, not scheduled. Restore offers “Add to” the vault or “Open as a Separate Vault”, never “replace”. The recovery kit screen says the kit brings back the key and not the data, and offers a backup copy too. A KeePass export asks for its own file password and says what does not travel.
- **Simultaneous edits.** No alert. A quiet note appears only on an item whose password was changed on two devices, and the losing value is kept under Previous Passwords. A full history view is not approved or planned; [items](items.md) keeps “no history table”.
- **Groups.** Role names are “Manages members”, “Can change items” and “Can view only”; managing includes changing. A person is invited once, in person or on a trusted call, with a code and confirmation words on which neither button is primary; after that they are picked for other groups with no code. Moving items into a shared group states the three truths on the sheet. New logins from Safari go to Only Me. A view-only member is not offered backup or export, and view-only protects against accidents, not against the member.
- **Removing a person** comes first, and the list of passwords they could see second, scoped to the group, marked off as each is changed.

Still open, listed as questions on the mock pages: whether a vault needs a name at all; whether an app can tell that iCloud Keychain is off; what opens the vault when Face ID fails; whether a child's Apple Account can accept a shared group; whether one manager can remove another; what happens to a removed person's own items in a group; where the passwords-to-change list is kept; whether `.psss` can show as one item; whether an iCloud Drive folder is reliable as a location; server type detection; the backup file's name; what a KeePass export carries of history; how the iCloud copy is deleted; and removing a lost device.

## Costs and risks

- **Psss would own a protocol.** The primitives are standard; the composition is new, above all the membership chain. It needs an independent review before family data depends on it, and it replaces part of the planned KDBX codec audit rather than adding to it.
- **KeePassXC and Strongbox can no longer open the live vault.** They open an exported copy. This changes the promise in the [product contract](product.md) from “a KeePass-compatible file you own” to “an open format you own, with KDBX in and out”. People who want to keep editing one `.kdbx` in place in two apps lose that.
- **Removal cannot unsend.** A removed person keeps what they already saw. The app lists those passwords to change, as already planned.
- **Storage can withhold recent records.** The per-device hash chains expose gaps and forks. They cannot expose a tail that was never delivered. No design without a trusted server can.
- **More metadata is visible than with one blob:** roughly how many records, when they were written and how many devices write. Padding and opaque names limit it.
- **A member with a far-future clock wins every same-field merge.** Members are trusted to write, losing values stay in history, and clients can refuse clocks too far ahead.
- **Work set aside:** coordinated whole-file writes, rollback copies, the conflict alert and the planned entry-level merge. The KDBX codec, the importers and everything above the store stay.

## What it changes in the plan

Read this section as the plan for phase 2 (2026-11-24). For 1.0 the spikes and the store stay on KDBX: S4 splits into S4a (sync inside KDBX, phase 1) and S4b (the record log), opening a `.kdbx` in place stays, and the conflict alert is needed again.

- **Kept:** S0 (fill from the real vault), S2 (extension budget, now measured against the local index), S3, S5, S6 (key wrapping, which becomes the key layers above), S7, all interface work, the importers.
- **Replaced:** S4 (sync inside KDBX) and the M1 “iCloud sync” item become a sync spike and a store on this format: two transports, three devices, the same 200 scripted rounds with no lost edit and no prompt.
- **Brought forward:** family sharing stops depending on entry-level merge, and remote storage is a second transport, not a new project.
- **Narrowed:** S1 (the KDBX codec) now serves import and export. Opening a `.kdbx` in place and editing it alongside another app is dropped.
- **Reversed:** “no custom crypto protocol” in [architecture](architecture.md). The primitives stay standard; the protocol is ours and is reviewed before real logins depend on it.
- **Not yet reworked:** the screens in [experience](experience.md) that name a KeePass file, a key file or iCloud Drive as a location (first launch, lock screen, Setup vault details, Recently Deleted footer). They describe today's build and need new mocks before they change.

## Decisions for the owner

| Decision | Recommendation |
| --- | --- |
| Adopt this format as the source of truth, with KDBX as import and export | **Decided 2026-11-23: adopted.** |
| Post-quantum key wrapping from the first version | **Decided 2026-11-23: yes, with a floor of iOS 26 and macOS 26.** The X-Wing hybrid (ML-KEM-768 with X25519) is the HPKE key exchange. Wrapped keys stored in a cloud are exactly what an attacker would collect now and decrypt later. CryptoKit has it from iOS 26 and macOS 26 as `XWingMLKEM768X25519_SHA256_AES_GCM_256`, so all record and key cryptography comes from the system with no added library. iOS 26 runs on the iPhone 11 and later, which covers the family's iPhone 12 and 14; going lower would add only phones stuck on iOS 18 and would cost either the post-quantum protection or a bundled ML-KEM. Still to show: that CryptoKit, Go and the reference implementation agree on the test vectors. |
| Reuse the age file format for wrapped keys | No. Verified 2026-11-23: age has post-quantum recipients from version 1.3.0, but it is a whole-file format with its own header and passphrase mode (scrypt), CryptoKit has no age support, and what is wrapped here is one 32-byte key, which HPKE does directly on every platform. The reference tool gives Windows and Linux the same reach. The [specification](format-spec.md) is drafted on this assumption. |
| The person key: synced by iCloud Keychain, or wrapped to each device | **Decided 2026-11-23, approved with the mocks:** iCloud Keychain by default on Apple devices, with the vault password and recovery kit optional under Advanced. The vault is as safe as the Apple Account and device passcode, no safer. |
| Sealing the same record twice on Apple devices | **Replaced 2026-12-21 by the salt rule of draft 6**: the salt covers the whole body, signatures included, so a second (randomised) signature gives another salt and no key and nonce are reused; a writer still seals once and resends stored bytes to avoid forking its own chain. Earlier decision, 2026-11-23: never seal twice. CryptoKit's Ed25519 signer adds randomness and has no deterministic mode, so the same body sealed twice gives two different records. The app keeps the system's signer; a device stores each sealed record durably before it leaves the device and only ever resends those bytes. This is a security rule as well: two seals of one body would encrypt two plaintexts under one key and nonce, which exposes that record's authentication key though not its content, so a writer that loses the bytes writes the change again as a new record. Whether the format should make that mistake harmless is a question for the outside reviewer. The alternative, a hand-written deterministic signer, would have put secret-key arithmetic in first-party code. See [specification 4.1](format-spec.md#41-sealed-record). |
| Order and the scope of 1.0 | **Decided 2026-11-24: 1.0 is a KeePass vault for one person, and this format with sharing by group is phase 2,** reached by moving a vault. This replaces the decision of 2026-11-23 that sharing by group is part of 1.0. Within phase 2 the build order is unchanged: one person on several devices first, shared groups second. The invitation exchange, membership forks, the `CKShare` mapping and the child account question are phase 2 work, and the independent review of the specification gates phase 2, not 1.0. |

## Post-quantum signatures (draft 6, 2026-12-21)

Decisions, measurements, roadmap and open review findings are kept in [post-quantum](post-quantum.md); this section is the summary.

Key wrapping was already hybrid post-quantum (X-Wing). Signatures were Ed25519 only, so a quantum computer could forge any record and any card. Every record now carries two signatures, Ed25519 and ML-DSA-65 (FIPS 204), and both must verify. The person's `pid` is a SHA-256 hash of the two public signing keys and the X-Wing key; the card is those three keys, unsigned and checked by the hash. The salt is derived from the whole body, signatures included.

What each break does, alone and together (the exposure the format has):

| Break | Effect |
| --- | --- |
| Ed25519 alone (quantum computer) | Nothing: forging a record also needs the ML-DSA signature. |
| ML-DSA-65 alone (a lattice attack) | Nothing: forging a record also needs the Ed25519 signature. |
| Both | Records and cards can be forged by someone who holds a group key (a member, or a former member with old keys). Storage alone is not enough: records are sealed under the group key. Reading is not affected. |
| X-Wing | Wrapped group keys can be recovered by an attacker who collected them. Unchanged by this work; that is the main harvest-now risk. |
| A former member or a reader who holds the group key | Can read what they could read; cannot alter another member's record. Unchanged. |

Costs, measured with the Node reference implementation: a sealed record is 3,672 to 3,928 bytes instead of about 600 (the signature alone is 3,309 bytes), ML-DSA-65 verification about 0.15 ms and signing about 0.8 ms; the pure-JavaScript Ed25519 check (1.4 ms) still dominates. 20,000 records take about 42 s to fold and verify in the reference implementation, about 3 s more than without ML-DSA. The cost for the AutoFill extension (key derivation, signing time, memory on the oldest supported phone) has not been measured and needs a Mac.

Why per record and why both: a signature inside the encryption protects members from each other, not from storage, so the benefit is limited to a former or view-only member who holds keys and a quantum computer. The alternatives (ML-DSA on authority records only, or one signature per checkpoint) save bytes but leave a writer's edit forgeable, and the format cannot change algorithm later without a new vault, so the owner confirmed both signatures on every record on 2026-12-22, on condition that gate B2 passes and the AutoFill extension can sign comfortably ([post-quantum](post-quantum.md)). A 1,000-item KeePass import is about 4 MB as 1,000 records.

Not decided or not done: whether CryptoKit derives the same ML-DSA-65 key from a seed (gate B2: if not, the fallback is Ed25519 only plus an epoch-clock rule (a new draft, since the `pid` hash includes the ML-DSA key; see [post-quantum](post-quantum.md))); ML-DSA-87 or SLH-DSA for the authority records (left to the outside reviewer); whether iCloud Keychain, which carries the person secret, is post-quantum. No product claim of "post-quantum" is made until these are answered.

## Roadmap

### Next steps, in order (set 2026-11-23)

Since the phasing of 2026-11-24 none of these steps is on the way to 1.0; they lead to phase 2 and run behind the phase 1 work in the [roadmap](roadmap.md#two-phases-owner-2026-11-24). The order among them stands. Two additions for the move itself: a mock of the one-tap move, and a round trip test from KDBX into this format and back out.

The specification and the schema stay drafts and are changed only when one of these steps shows something wrong. Each step is written by one agent and checked by another.

1. **Key custody spike (S6).** On the Mac and an iPhone: whether a Keychain item that syncs through iCloud Keychain can carry any access control, how long it takes to reach the second device, what the app sees when iCloud Keychain is off, whether the AutoFill extension can read it, and whether a device-only key behind Face ID or Touch ID guarding the local index is enough. Done when this document says where the person's secret sits on a device and how the “waiting for your key” screen is decided, or says the default must change.
2. **CloudKit, the parts the first spike left out.** Push notifications and background time on iOS, so that a save in flight finishes and a device learns of changes without polling. Then a `CKShare` on a group's zone with a second Apple Account, including a child's account, which the sharing screens depend on. Also a device that restarts and continues its own chain, a record above 1 MB, and two devices whose clocks disagree. Needs a second Apple Account from the owner.
3. **The rest of the format in Swift,** against the vectors that already exist: membership records and forks, checkpoints, attachments in chunks, the folder layout and the item schema. Then the store can be built on it.
4. **Bring the reference implementation level with the specification:** done for draft 6 (2026-12-21), including the clock counter rule and the second-signature vectors.
5. **Folder transport spike:** the same scripted rounds over a folder in iCloud Drive and in one non-Apple sync tool, with three devices.
6. **Lower the deployment targets** to iOS 26 and macOS 26 and build both schemes.
7. **Write the sections the spikes were to shape:** the invitation and device approval exchanges, the backup file and the KeePass export mapping, and the CloudKit records for wrapped keys, membership and shared groups.
8. **Outside cryptographic review** of the specification, not booked. The questions for it are collected in [specification section 11](format-spec.md#11-known-weaknesses-to-put-to-the-reviewer); the newest are whether sealing a body twice should be made harmless by the format, and whether the signature equation must be cofactored.
9. **A record-log store behind `VaultStore`,** with the local index the AutoFill extension reads, and then the approved screens.

Waiting on the owner: the age envelope decision (recommendation: no), a second Apple Account for step 2, and booking the review. The test zones named `spike-…` in the development environment of `iCloud.app.psss` can be cleared with Reset Environment in the CloudKit Console at any time.

### Status

- [x] Owner decision to adopt (2026-11-23).
- [ ] Owner decision on the one open row above (the age envelope).
- [ ] Lower the project's deployment targets from 27 to iOS 26 and macOS 26 and build both schemes; any interface code that needs 27 gets a fallback. The oldest phones to test on are the iPhone 11 and 12.
- [x] Verified X-Wing HPKE in CryptoKit, Go and Python, and age's post-quantum recipients (2026-11-23).
- [~] Byte-level [specification](format-spec.md): draft 5 (2026-11-23). Draft 2 answered the 36 findings of the first independent implementation; draft 3 answers the 12 of the second pass and the direction review (deterministic sealing, removal and new key in one record, checkpoints that keep history, folder files that never change). Drafts 4 and 5 answer the later passes and their validation; draft 5 adds that a new epoch must bring a new key. Draft 6 (2026-12-21) makes every signature a pair, Ed25519 and ML-DSA-65. The reference implementation for Node 24 in `Packages/format/` follows draft 6, with 162 tests and 857 vectors (`scripts/test-format.sh`); the independent run was made on draft 5 and has not been repeated. Not yet specified: the invitation and approval exchanges, the backup file and the CloudKit record types. Not yet shown: that Go agrees with the X-Wing and HPKE vectors.
- [~] Swift implementation of the core in `App/Core/Format/` (2026-11-23), written from the specification and the vectors alone and checked by an independent validator: deterministic CBOR, person keys and cards, sealing and opening records, clock and order, folding item changes, wrapped group keys and the three slot types. **Written against draft 5: the vectors changed in draft 6 (hashed `pid`, unsigned card, two signatures), so this status is stale and the Swift tests fail until the port is done ([post-quantum](post-quantum.md)).** Of the 369 vectors then in scope, 339 passed, 29 match in part, none fails and one (Argon2id at a gigabyte) runs only on request (`scripts/test-format-swift.sh`). CryptoKit's X-Wing and HPKE open everything the reference implementation and Python sealed, and the 19 things CryptoKit sealed open in the reference implementation (`scripts/test-format-interop.sh`). 24 of the partial matches have one cause, CryptoKit's randomized Ed25519 signatures (they match byte for byte with the vector's signature put in; see the decision in the table above); the other five need encapsulation randomness that CryptoKit does not accept from a caller. CryptoKit alone does not make the signature checks of specification section 1.2, so they are written out in `Ed25519Strict.swift`. Both app schemes build with the code in. Not yet in Swift: membership and forks, checkpoints, attachments, the folder layout and the item schema. Nothing in the app uses it yet.
- [~] Spike: CloudKit. Done 2026-11-23 for one Apple Account: a Mac and an iPhone exchanged 400 sealed records over 200 rounds of both changing the same field, and ended with the same records and the same item, with no lost edit and no prompt (`scripts/spike-sync.sh`, transport in `App/Core/Sync/`, rechecked from the logs by an independent validator). A second run repeated it with every round simultaneous: a record reached the other device in about 1.2 s (median; worst 3.7 s) with half-second polling. In the first run 60 rounds were not simultaneous because the phone's app had been put in the background and caught up afterwards, which showed that sync on iOS needs background time and push notifications. The record layout is in [specification 8.3](format-spec.md#83-cloudkit). Still to do: a `CKShare` with a second Apple Account, including whether a child's Apple Account can accept it; push notifications.
- [ ] Spike: the folder transport in iCloud Drive and one non-Apple sync tool, with three devices and scripted concurrent edits.
- [ ] Reference command-line tool that reads and writes a folder vault on macOS, Windows and Linux. Designed as the core command line (`@psss/vault`, `@psss/cli`) in [command line](cli.md#part-1-the-core-command-line), 2026-11-24; not built.
- [ ] Independent review of the protocol before real logins depend on it.
- [ ] A record-log store behind `VaultStore`, with the local index the AutoFill extension reads.
- [~] [Item schema](format-schema.md): One field per thing that must merge whole, a separate field per website, custom field, attachment and tag so that two devices adding one each both survive, ten previous passwords kept through checkpoints, and moving between groups as two writes. It is at draft 3 and in the reference implementation, with 162 tests and 827 vectors confirmed by an independent run. Iteration on the specification and the schema stopped here on 2026-11-23, by agreement with the owner: both stay drafts until the Swift implementation, the CloudKit and Keychain spikes and an outside review have had their say. The KeePass mapping in [items](items.md) becomes the import and export mapping.
- [ ] KDBX export of a whole vault, verified in KeePassXC, as the way out.
- [x] Mocks approved on 2026-11-23: `Design/Mocks/vault-create-and-devices.html`, `vault-locations-and-backup.html` and `family-sharing.html`. They are deleted when their screens are built. Not yet drawn: the lock screen and the vault password screen for the new format.
