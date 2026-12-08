
- Artist pictures: admin-owned artist_profiles rows are readable by all signed-in users as defaults; a user's own row overrides. Why: shared artwork without extra work for listeners.
- Songs copied from Public (source_track_id set) can never be public (DB check constraint). Why: prevents re-sharing borrowed songs.
- Upload duplicate matching uses `findRenamedMatch` in src/lib/duplicates.ts (strips track numbers, quality tags, artist prefixes, niqqud). Every name part must match; a part may be dropped only when it is the song's known artist. Matches against Public or borrowed songs are held back with an "Upload anyway" toast action; matches with the user's own uploads go to the Replace/Keep/Skip prompt. Why: stop renamed re-uploads without losing the own-library choice.
- Duplicate matching compares title keys only within the detected media kind; file signatures precede MIME/extension fallbacks and unknown files are rejected. Why: artist prefixes and same-title audio/video must not cause false blocks.
- Resolve default artwork through `trackArtwork` and store missing upload covers as null. Why: the current logo replaces legacy stock placeholders without overwriting genuine artwork.
- "New in Public" seen-times are per user in localStorage (`lb-public-seen:<uid>`). Why: a cosmetic indicator that needs no table.
