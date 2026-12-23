import { useState } from "react";
import { FlaskConical, Power, Radio } from "lucide-react";
import { Pill } from "@/components/admin/primitives";
import { adminApi, type FeatureLine, type FeatureStage } from "@/components/admin/api/adminApi";
import { Confirm, Empty, ErrorBox, fmtDate, Loading, Toolbar, useLoad, useToast } from "@/components/admin/kit";
import { Choices } from "@/components/admin/strip";

/* FEATURES: open a feature to everyone, keep it for test users, or close it.
   Saved on the server and seen by every server within ten seconds - no
   deploy. A plan's own numbers still apply on top: global search open to
   everyone still means none a month on Free and Lite. */

const STAGES: { stage: FeatureStage; label: string; short: string; icon: typeof Radio }[] = [
  { stage: "OPEN", label: "Open", short: "Open to everyone", icon: Radio },
  { stage: "TESTING", label: "Test users only", short: "Test users only", icon: FlaskConical },
  { stage: "CLOSED", label: "Closed", short: "Closed for everyone", icon: Power },
];

const TONE: Record<FeatureStage, "ok" | "warn" | "bad"> = { OPEN: "ok", TESTING: "warn", CLOSED: "bad" };

function who(f: FeatureLine) {
  return f.minPlan === "ROLE_NORMAL_HR" ? "Every plan" : `Every plan from ${f.minPlanName} up`;
}

/** What choosing this stage does, in plain words, for the confirm box. */
function consequence(f: FeatureLine, stage: FeatureStage, testUsers: number) {
  switch (stage) {
    case "OPEN":
      return `${who(f)} can use ${f.label}, and test users too. Each plan's own numbers still apply.`;
    case "TESTING":
      return `Only test users can use ${f.label} (${testUsers === 1 ? "1 test user" : `${testUsers} test users`} now). Everyone else sees it as coming soon, and the server refuses it before anything is searched or charged.`;
    case "CLOSED":
      return `Nobody can use ${f.label}, test users included. People are told it is switched off for now. Nothing already saved is lost, and opening it again brings it straight back.`;
  }
}

export function Features() {
  const { data, error, loading, reload, setData } = useLoad(() => adminApi.features());
  const [asking, setAsking] = useState<{ f: FeatureLine; stage: FeatureStage } | null>(null);
  const [show, setShow] = useState("");
  const toast = useToast();

  if (loading && !data) return <Loading label="Loading features…" />;
  if (error && !data) return <ErrorBox message={`Couldn't load the features. ${error}`} onRetry={reload} />;
  if (!data) return null;

  const shown = data.features.filter((f) => !show || f.stage === show);

  return (
    <>
      <Toolbar>
        <Choices
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "", label: "All features", n: data.features.length },
            ...STAGES.map((s) => ({ value: s.stage, label: s.short, n: data.features.filter((f) => f.stage === s.stage).length })),
          ]}
        />
      </Toolbar>

      {shown.length === 0 && <div className="px-card"><Empty>No feature is like that now.</Empty></div>}
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-features>
        {shown.map((f) => (
          <li key={f.key} className="px-card flex flex-col gap-4 p-4 sm:p-5" data-feature={f.key}>
            <div className="flex-grow">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold">{f.label}</h3>
                <Pill tone={TONE[f.stage]}>{STAGES.find((s) => s.stage === f.stage)?.short ?? f.stage}</Pill>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{f.about}</p>
            </div>

            <Choices
              ask
              hideLabel
              label={`${f.label}: who can use it`}
              value={f.stage}
              onChange={(stage) => setAsking({ f, stage: stage as FeatureStage })}
              options={STAGES.map((s) => ({ value: s.stage, label: s.label, icon: s.icon }))}
            />

            <p className="text-xs text-muted-foreground">
              {f.stage === "OPEN"
                ? `${who(f)} can use it now.`
                : f.stage === "TESTING"
                  ? "Only test users can use it now; everyone else sees Coming soon."
                  : "Nobody can use it now; people see Switched off for now."}{" "}
              {f.changed ? (
                <>
                  Set by {f.updatedBy || "an admin"}
                  {f.updatedAt ? ` on ${fmtDate(f.updatedAt)}` : ""}
                  {f.stage !== f.defaultStage
                    ? ` (normally: ${STAGES.find((s) => s.stage === f.defaultStage)?.label.toLowerCase()}).`
                    : "."}
                </>
              ) : (
                "This is how it normally is."
              )}
            </p>
          </li>
        ))}
      </ul>

      <p className="px-1 text-xs text-muted-foreground">
        {data.testUsers === 1 ? "1 account is a test user." : `${data.testUsers} accounts are test users.`} To make someone a test user,
        open them under People. Every change is kept in the audit log.
      </p>

      {asking && (
        <Confirm
          title={`${asking.f.label}: ${STAGES.find((s) => s.stage === asking.stage)?.label.toLowerCase()}?`}
          body={consequence(asking.f, asking.stage, data.testUsers)}
          confirmLabel={asking.stage === "OPEN" ? "Open it" : asking.stage === "TESTING" ? "Test users only" : "Close it"}
          danger={asking.stage === "CLOSED"}
          onConfirm={() =>
            adminApi.setFeature(asking.f.key, asking.stage).then((v) => {
              setData(v);
              toast.show(
                `${asking.f.label} is ${asking.stage === "OPEN" ? "open" : asking.stage === "TESTING" ? "for test users only" : "closed"}.`,
              );
            })
          }
          onClose={() => setAsking(null)}
        />
      )}
      {toast.node}
    </>
  );
}
