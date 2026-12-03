
- Artist pictures: admin-owned artist_profiles rows are readable by all signed-in users as defaults; a user's own row overrides. Why: shared artwork without extra work for listeners.
- Songs copied from Public (source_track_id set) can never be public (DB check constraint). Why: prevents re-sharing borrowed songs.
- Upload duplicate matching uses `findRenamedMatch` in src/lib/duplicates.ts (strips track numbers, quality tags, artist prefixes, niqqud). Matches against Public or borrowed songs block the file; matches with the user's own uploads go to the Replace/Keep/Skip prompt. Why: stop renamed re-uploads without losing the own-library choice.
- "New in Public" seen-times are per user in localStorage (`lb-public-seen:<uid>`). Why: a cosmetic indicator that needs no table.
