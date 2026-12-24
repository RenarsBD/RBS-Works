# Security Specification — CB1000R Journal

## Data Invariants
1. Both `photos` and `projects` are intentionally public read-only collections for visitors (`get`, `list` with bounded queries), containing zero PII.
2. Only the verified site owner (`request.auth.token.email_verified == true && request.auth.token.email.lower() == 'renars.briksdravnieks@gmail.com'`) may `create`, `update`, or `delete` documents in `photos` or `projects`.
3. `authorId` must equal `request.auth.uid` on creation and remain immutable on update.
4. `createdAt` must equal `request.time` on creation and remain immutable on update.
5. `id` path variable and `data.id` field must match `^[a-zA-Z0-9_\-]+$` and stay bounded to 128 chars.
6. Every string field enforces strict `.size()` bounds and `imageUrl` restricts schemes to `https://` or compressed `data:image/(jpeg|jpg|png|webp);base64,`.
7. `parts` array is strictly bounded (`1 <= size() <= 20`) with string validation on index 0.
8. Unknown/ghost fields are blocked on create via `hasOnly(...)` and on update via `affectedKeys().hasOnly(...)`.

## Adversarial Test Cases ("Dirty Dozen")
1. Unauthenticated visitor creates a `photos` document -> DENIED.
2. Signed-in non-owner Google user creates a `photos` document -> DENIED.
3. Spoofed owner email with `email_verified: false` creates a `photos` document -> DENIED.
4. Owner creates a `photos` document with `authorId` set to another UID -> DENIED.
5. Owner creates a `photos` document with shadow field `isAdmin: true` -> DENIED.
6. Owner creates a `photos` document with `imageUrl: "javascript:alert(1)"` -> DENIED.
7. Owner creates a `photos` document with a client-forged `createdAt` timestamp -> DENIED.
8. Owner updates a `photos` document mutating `authorId` or `createdAt` -> DENIED.
9. Owner creates a `photos` document with an invalid ID containing slashes/spaces -> DENIED.
10. Signed-in non-owner deletes a `projects` document -> DENIED.
11. Owner creates a `projects` document with `parts` array of 25 elements -> DENIED.
12. Owner writes to an undeclared collection `/admins/fake` -> DENIED by global default-deny rule.
