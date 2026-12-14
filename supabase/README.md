# Travel Agent database

The migration targets PostgreSQL 17 with Supabase's existing anon, authenticated and service_role roles. Keep the travel schema private. Use the Supabase migration runner against a dedicated development project when ready. Only files in migrations belong in that workflow. Never apply the tests directory to a shared database. Its fixtures contain dummy ciphertext and its assertions delete data.

## Access boundary

- All ten tables have RLS enabled, with no browser policies. The server needs a trusted direct PostgreSQL connection with the service_role privileges and BYPASSRLS. Keep database credentials and encryption keys out of client bundles.
- The server must validate the session and authorize every operation. A privileged connection can see all rows. Owner comes from trips.owner_id. Only additional viewers and editors belong in trip_members. Recheck membership before returning attachments or discussions. Public view links need a separate field allowlist.
- Store SHA-256 digests of high-entropy tokens as 32 bytes. Encrypt the recoverable UserID outside the database. Store private object paths, never signed URLs. Bucket setup, object cleanup, key management and session handling belong to later PRs.

## Write contracts

- Use the default READ COMMITTED isolation. Update a Trip or Trip Track with its ID and expected version in the WHERE clause. The trigger increments version. Handle zero affected rows as a conflict after checking authorization and existence.
- Use IANA zone names. Store instants as timestamptz and calendar dates separately. Trip bounds include both local dates. A flight may cross the date line. Hotels require the checkout date even if exact times are unknown.
- Redeem an invitation by updating the matching unused, unrevoked token with RETURNING and inserting the membership in the same transaction. Do not grant membership if the update returns no row.
- For Concierge, null resolution means open. Resolve as added with a same-Trip track, or cancelled without one. Deleting a linked track leaves an added resolution with a null link. Reopening clears all resolution fields and the link. Sort by the latest of creation, resolution and last reply. Member permissions and transitions are checked in the future API.
- SQL tests simulate role grants on stock PostgreSQL. They do not validate a hosted Supabase project's configuration or the future application authorization logic.
