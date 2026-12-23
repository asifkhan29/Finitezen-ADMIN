import { useState } from "react";
import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { Desk } from "./FeedbackDesk";
import { HiringNeeds } from "./HiringNeeds";

/** What people wrote to us: help requests, feedback, and what they hire for. */
export function Messages() {
  const [waiting, setWaiting] = useState<number | null>(null);
  return (
    <Page
      page={PAGES.messages}
      marks={{ support: waiting ? { n: waiting, alert: true } : undefined }}
      show={{ support: <Desk kind="support" onWaiting={setWaiting} />, feedback: <Desk kind="feedback" />, needs: <HiringNeeds /> }}
    />
  );
}
