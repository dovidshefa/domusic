UPDATE public.tracks SET is_public = false WHERE source_track_id IS NOT NULL AND is_public = true;
ALTER TABLE public.tracks ADD CONSTRAINT tracks_borrowed_not_public CHECK (source_track_id IS NULL OR is_public = false);
CREATE POLICY "admin artist pictures readable" ON public.artist_profiles FOR SELECT TO authenticated
  USING (public.has_role(user_id, 'admin'::public.app_role));