import { Page } from "@/components/admin/page";
import { PAGES } from "@/components/admin/pages";
import { SignIns } from "./SignIns";
import { Subscriptions } from "./Subscriptions";
import { Users } from "./Users";

/** Everyone with an account, which plan they are on, and when they signed in. */
export function People() {
  return <Page page={PAGES.people} show={{ everyone: <Users />, plans: <Subscriptions />, signins: <SignIns /> }} />;
}
