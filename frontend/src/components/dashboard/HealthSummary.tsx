import {
  activityStatus,
  heartRateStatus,
  riskStatus,
  sleepStatus,
  valueOrDash,
} from "../../lib/healthStatus";
import type { Health } from "../../types/elderCare";
import Badge from "../ui/Badge";
import Card from "../ui/Card";
import EcgTrace, { type EcgStatus } from "../ui/EcgTrace";

interface HealthSummaryProps {
  health: Health;
  /** Status untuk garis detak di bagian atas. */
  ecg: EcgStatus;
}

function HealthSummary({ health, ecg }: HealthSummaryProps) {
  const hr = heartRateStatus(health.heartRate);
  const activity = activityStatus(health.activity);
  const sleep = sleepStatus(health.sleep);
  const risk = riskStatus(health.risk);

  const items = [
    {
      label: "Detak jantung",
      value: valueOrDash(health.heartRate),
      unit: health.heartRateUnit,
      badge: hr,
    },
    { label: "Aktivitas hari ini", value: `${health.activity}%`, unit: "", badge: activity },
    {
      label: "Durasi tidur",
      value: valueOrDash(health.sleep),
      unit: health.sleepUnit,
      badge: sleep,
    },
    { label: "Status risiko", value: health.risk, unit: "", badge: risk },
  ];

  return (
    <section className="mb-8" aria-label="Ringkasan kesehatan lansia">
      <Card>
        <div className="kertas-ekg border-b border-border px-5 py-3">
          <EcgTrace status={ecg} className="h-10" />
        </div>
        <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
          {items.map((item) => (
            <div key={item.label} className="px-5 py-5">
              <dt className="text-sm text-muted">{item.label}</dt>
              <dd className="mt-2">
                <span className="angka text-5xl font-semibold text-ink">{item.value}</span>
                {item.unit && <span className="ml-1.5 text-sm text-muted">{item.unit}</span>}
              </dd>
              <dd className="mt-3">
                <Badge variant={item.badge.variant}>{item.badge.label}</Badge>
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  );
}

export default HealthSummary;
