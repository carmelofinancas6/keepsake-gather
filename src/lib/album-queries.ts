import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type EventRow = Tables<"events">;
export type MediaItemRow = Tables<"media_items">;
export type MediaLikeRow = Tables<"media_likes">;
export type MediaCommentRow = Tables<"media_comments">;

export interface EnrichedMediaItem extends MediaItemRow {
  signedUrl: string;
  likes: MediaLikeRow[];
  comments: MediaCommentRow[];
}

export async function fetchEventBySlug(slug: string): Promise<EventRow | null> {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchEventById(eventId: string): Promise<EventRow | null> {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchEventFeed(eventId: string): Promise<EnrichedMediaItem[]> {
  const [mediaRes, likesRes, commentsRes] = await Promise.all([
    supabase
      .from("media_items")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("media_likes").select("*").eq("event_id", eventId).limit(1000),
    supabase
      .from("media_comments")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: true })
      .limit(1000),
  ]);

  if (mediaRes.error) throw mediaRes.error;
  if (likesRes.error) throw likesRes.error;
  if (commentsRes.error) throw commentsRes.error;

  const items = mediaRes.data ?? [];
  const likes = likesRes.data ?? [];
  const comments = commentsRes.data ?? [];

  const signedMap = new Map<string, string>();
  if (items.length > 0) {
    const paths = items.map((item) => item.storage_path);
    const { data: signedList, error: signErr } = await supabase.storage
      .from("event-media")
      .createSignedUrls(paths, 3600);
    if (!signErr && signedList) {
      for (const entry of signedList) {
        if (entry.path && entry.signedUrl) {
          signedMap.set(entry.path, entry.signedUrl);
        }
      }
    }
  }

  const likesByMedia = new Map<string, MediaLikeRow[]>();
  for (const like of likes) {
    const list = likesByMedia.get(like.media_id);
    if (list) list.push(like);
    else likesByMedia.set(like.media_id, [like]);
  }

  const commentsByMedia = new Map<string, MediaCommentRow[]>();
  for (const comment of comments) {
    const list = commentsByMedia.get(comment.media_id);
    if (list) list.push(comment);
    else commentsByMedia.set(comment.media_id, [comment]);
  }

  return items.map((item) => ({
    ...item,
    signedUrl: signedMap.get(item.storage_path) ?? "",
    likes: likesByMedia.get(item.id) ?? [],
    comments: commentsByMedia.get(item.id) ?? [],
  }));
}

export function eventBySlugQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ["event", "slug", slug],
    queryFn: () => fetchEventBySlug(slug),
  });
}

export function eventFeedQueryOptions(eventId: string) {
  return queryOptions({
    queryKey: ["event-feed", eventId],
    queryFn: () => fetchEventFeed(eventId),
    staleTime: 10_000,
  });
}

export async function fetchHostEvents(): Promise<Array<EventRow & { mediaCount: number }>> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: events, error } = await supabase
    .from("events")
    .select("*")
    .eq("host_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const list = events ?? [];
  const counts = await Promise.all(
    list.map(async (ev) => {
      const { count } = await supabase
        .from("media_items")
        .select("id", { count: "exact", head: true })
        .eq("event_id", ev.id);
      return { id: ev.id, count: count ?? 0 };
    }),
  );
  const countMap = new Map(counts.map((c) => [c.id, c.count]));
  return list.map((ev) => ({ ...ev, mediaCount: countMap.get(ev.id) ?? 0 }));
}

export function hostEventsQueryOptions() {
  return queryOptions({
    queryKey: ["host-events"],
    queryFn: fetchHostEvents,
  });
}

export async function deleteMediaWithFile(item: { id: string; storage_path: string }) {
  await supabase.storage.from("event-media").remove([item.storage_path]);
  const { error } = await supabase.from("media_items").delete().eq("id", item.id);
  if (error) throw error;
}