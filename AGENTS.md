
- Artist pictures: admin-owned artist_profiles rows are readable by all signed-in users as defaults; a user's own row overrides. Why: shared artwork without extra work for listeners.
- Songs copied from Public (source_track_id set) can never be public (DB check constraint). Why: prevents re-sharing borrowed songs.
