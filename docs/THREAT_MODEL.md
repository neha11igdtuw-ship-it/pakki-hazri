# Threat model

**Asset:** the truth of "this person worked this day for this wage, and both sides agreed".

## Layers
1. **Phone signature.** Each phone creates an ECDSA P-256 key with WebCrypto. The private key is non-extractable. Every entry and every answer is signed before it leaves the phone, even offline.
2. **Pinned confirmation.** A confirmation contains the SHA-256 of the exact text the other side signed. Change that text and the confirmation no longer applies.
3. **Hash chain and server signature.** Each record includes the previous record's hash and an Ed25519 server signature.
4. **Independent check.** A worker can download the ledger and verify it with `tools/verify.ts`, offline and without our server.

## Attacks
| Attacker | Attempt | Result | Shown by |
|---|---|---|---|
| Database admin | Edit a wage | Detected (hash) | `npm run tamper`, test |
| Database admin | Delete the latest records | Detected when an earlier certificate is checked (chain head) | test |
| Insider with the server key | Rewrite the whole chain | Detected (phone signature) | `npm run forge`, test |
| Insider plus one party | Re-sign one side's entry | Detected (pinned confirmation) | test |
| Thief of a login token | Write from an unregistered key | Refused | test |
| Network attacker | Change an entry in transit | Refused (signature) | test |
| Other contractor | Confirm someone else's entry | Refused (party check) | test |
| Insider with the server key | Sign a certificate claiming extra days | Rejected (days are recounted from the signed records) | test |
| Finder of a lost phone | Keep signing | Refused once the owner changes the PIN, which blocks other phones and ends their sessions | test, e2e |
| Anyone | Invent days with impossible dates | Refused | test |
| Anyone | Guess a 4-digit PIN | Locked for 15 minutes after 5 tries, per server process | test |

## Not solved
- **False key enrolment.** A malicious server, or someone who knows the PIN, could register a new key for a person and sign *new* entries with it. The app shows each phone's key so it can be compared with an export. Next: approve a new phone from the old one, and publish a key log.
- **Malicious app code.** We serve the web app, so we could serve code that misuses the key. Next: a packaged app with published builds.
- **Collusion or pressure.** Two people can agree on a lie, or a worker can be pushed to confirm. Cryptography proves who signed, not that it was true. Next: site location, union attestation.
- **Lost phone before it is reported.** Entries signed between the loss and the PIN change look genuine. A forgotten PIN has no recovery route yet.
- **Deletion with no certificate issued.** Removing the newest records is invisible if nobody holds a certificate or export. Next: publish daily chain heads.
- **Names** of sites and contractors are supplied by the server and are not part of the signed text; ids are.
- **The public certificate page** runs its check on our server. The export is the server-independent route.
