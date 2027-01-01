import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { adminSalesApi } from "@/components/admin/api/adminSalesApi";
import { Btn, ErrorBox, Loading } from "@/components/admin/kit";

/** Where Google sends the admin back to after "Allow": hands the code to the server and goes on to Setup. */
export function SalesMailbox() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [failed, setFailed] = useState<string | null>(null);
  const once = useRef(false);
  useEffect(() => {
    // The code works one time: a second run in development mode would spend it.
    if (once.current) return;
    once.current = true;
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      setFailed(params.get("error") === "access_denied" ? "You pressed Cancel at Google, so nothing was connected." : "Google sent nothing back. Start again in Setup.");
      return;
    }
    adminSalesApi.connected(code, state).then(
      () => navigate("/sales?tab=setup", { replace: true }),
      (e) => setFailed(e?.message || "That didn't work."),
    );
  }, [params, navigate]);
  if (!failed) return <Loading label="Connecting the mailbox…" />;
  return (
    <div className="mx-auto max-w-lg space-y-4 pt-10">
      <ErrorBox message={failed} />
      <Btn tone="primary" onClick={() => navigate("/sales?tab=setup", { replace: true })}>Back to Setup</Btn>
    </div>
  );
}
