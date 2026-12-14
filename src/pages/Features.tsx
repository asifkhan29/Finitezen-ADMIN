import { useState } from "react";
import { FlaskConical, Power, Radio } from "lucide-react";
import { Pill, Section } from "@/components/admin/primitives";
import { adminApi, type FeatureLine, type FeatureStage } from "@/components/admin/api/adminApi";
import { Confirm, ErrorBox, fmtDate, Loading, PageTitle, useLoad, useToast } from "@/components/admin/kit";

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
  const toast = useToast();

  if (loading && !data) return <Loading label="Loading features…" />;
  if (error && !data) return <ErrorBox message={`Couldn't load the features. ${error}`} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <PageTitle
        title="Features"
        sub="Open a feature to everyone, keep it for test users, or close it. A change applies within ten seconds, with no deploy."
      />

      <Section title="Who can use what">
        <ul className="divide-y" data-features>
          {data.features.map((f) => (
            <li key={f.key} className="space-y-3 px-4 py-4" data-feature={f.key}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 max-w-prose">
                  <h3 className="text-sm font-semibold">{f.label}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{f.about}</p>
                </div>
                <Pill tone={TONE[f.stage]}>{STAGES.find((s) => s.stage === f.stage)?.short ?? f.stage}</Pill>
              </div>

              <div role="radiogroup" aria-label={`${f.label}: who can use it`} className="flex flex-wrap gap-2">
                {STAGES.map(({ stage, label, icon: Icon }) => {
                  const on = f.stage === stage;
                  return (
                    <button
                      key={stage}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-stage={stage}
                      onClick={() => !on && setAsking({ f, stage })}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        on ? "border-primary bg-accent text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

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
                      ? ` (default: ${STAGES.find((s) => s.stage === f.defaultStage)?.label.toLowerCase()}).`
                      : "."}
                  </>
                ) : (
                  "This is the default."
                )}
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <p className="text-xs text-muted-foreground">
        {data.testUsers === 1 ? "1 account is a test user." : `${data.testUsers} accounts are test users.`} Make someone a test
        user from their page under Users. Every change is in the audit log.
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
    </div>
  );
}
