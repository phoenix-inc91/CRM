"use client";

import { useEffect, useState } from "react";
import { localDate, localDateTime, relativeDay, utcDate, utcDateTime } from "@/lib/utils";

type Mode = "date" | "datetime" | "relative-day";

/**
 * Renders a timestamp without tripping hydration.
 *
 * The server and the client's first render both emit the deterministic UTC
 * string, so the two trees match exactly. Once mounted, the text swaps to the
 * viewer's own locale and timezone — which is what they actually want to read.
 */
export function Time({
  value,
  mode = "date",
  className,
}: {
  value: string | null | undefined;
  mode?: Mode;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  let text: string;
  if (mode === "relative-day") {
    // Already computed in UTC on both sides, so it needs no swap.
    text = relativeDay(value);
  } else if (mode === "datetime") {
    text = mounted ? localDateTime(value) : utcDateTime(value);
  } else {
    text = mounted ? localDate(value) : utcDate(value);
  }

  return (
    <span className={className} suppressHydrationWarning>
      {text}
    </span>
  );
}
