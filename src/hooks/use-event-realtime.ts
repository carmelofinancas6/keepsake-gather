import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useEventRealtime(eventId: string | undefined) {
  const queryClient = useQueryClient();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!eventId) return;

    const scheduleInvalidate = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["event-feed", eventId] });
        void queryClient.invalidateQueries({ queryKey: ["event"] });
      }, 180);
    };

    const suffix = Math.random().toString(36).slice(2, 10);
    const channel = supabase
      .channel(`event-album-${eventId}-${suffix}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${eventId}` },
        scheduleInvalidate,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") scheduleInvalidate();
      });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [eventId, queryClient]);
}