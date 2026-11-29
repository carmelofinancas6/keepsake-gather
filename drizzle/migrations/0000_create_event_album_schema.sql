-- Events table
CREATE TABLE public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  event_date DATE,
  description TEXT,
  uploads_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX events_host_id_created_at_idx ON public.events (host_id, created_at DESC);

GRANT SELECT ON public.events TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view events"
  ON public.events
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Hosts can create their own events"
  ON public.events
  FOR INSERT
  TO authenticated
  WITH CHECK (host_id = (SELECT auth.uid()));

CREATE POLICY "Hosts can update their own events"
  ON public.events
  FOR UPDATE
  TO authenticated
  USING (host_id = (SELECT auth.uid()))
  WITH CHECK (host_id = (SELECT auth.uid()));

CREATE POLICY "Hosts can delete their own events"
  ON public.events
  FOR DELETE
  TO authenticated
  USING (host_id = (SELECT auth.uid()));

-- Media items table (photos and videos stored in original uncompressed quality)
CREATE TABLE public.media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_token TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  storage_path TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  width INTEGER,
  height INTEGER,
  duration_seconds NUMERIC,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX media_items_event_id_created_at_idx ON public.media_items (event_id, created_at DESC);

GRANT SELECT, INSERT ON public.media_items TO anon;
GRANT SELECT, INSERT, DELETE ON public.media_items TO authenticated;
GRANT ALL ON public.media_items TO service_role;

ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view event media"
  ON public.media_items
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Guests can upload media to open events"
  ON public.media_items
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(guest_name)) > 0
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.uploads_enabled = true
    )
  );

CREATE POLICY "Hosts can delete media from their events"
  ON public.media_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.host_id = (SELECT auth.uid())
    )
  );

-- Media likes table
CREATE TABLE public.media_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  guest_token TEXT NOT NULL,
  guest_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (media_id, guest_token)
);

CREATE INDEX media_likes_event_id_idx ON public.media_likes (event_id);
CREATE INDEX media_likes_media_id_idx ON public.media_likes (media_id);

GRANT SELECT, INSERT, DELETE ON public.media_likes TO anon, authenticated;
GRANT ALL ON public.media_likes TO service_role;

ALTER TABLE public.media_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view media likes"
  ON public.media_likes
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Guests can like media"
  ON public.media_likes
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(guest_name)) > 0
    AND char_length(trim(guest_token)) > 0
  );

CREATE POLICY "Guests can remove likes"
  ON public.media_likes
  FOR DELETE
  TO anon, authenticated
  USING (true);

-- Media comments table
CREATE TABLE public.media_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_token TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX media_comments_event_id_idx ON public.media_comments (event_id);
CREATE INDEX media_comments_media_id_created_at_idx ON public.media_comments (media_id, created_at ASC);

GRANT SELECT, INSERT ON public.media_comments TO anon;
GRANT SELECT, INSERT, DELETE ON public.media_comments TO authenticated;
GRANT ALL ON public.media_comments TO service_role;

ALTER TABLE public.media_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view media comments"
  ON public.media_comments
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Guests can post comments"
  ON public.media_comments
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(guest_name)) > 0
    AND char_length(trim(content)) > 0
    AND char_length(content) <= 500
  );

CREATE POLICY "Hosts can delete comments from their events"
  ON public.media_comments
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.host_id = (SELECT auth.uid())
    )
  );

-- Storage RLS policies for event-media bucket
CREATE POLICY "Public read access for event media"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'event-media');

CREATE POLICY "Guests can upload original event media"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'event-media'
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id::text = (storage.foldername(name))[1]
        AND e.uploads_enabled = true
    )
  );

CREATE POLICY "Hosts can delete files from their event folder"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'event-media'
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id::text = (storage.foldername(name))[1]
        AND e.host_id = (SELECT auth.uid())
    )
  );

-- Enable realtime for live event feed updates
ALTER PUBLICATION supabase_realtime ADD TABLE public.media_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.media_likes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.media_comments;
