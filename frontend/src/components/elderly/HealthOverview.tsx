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
import WearableFreshness from "./WearableFreshness";

interface HealthOverviewProps {
  health: Health;
}

function formatDistance(m: number) {
  return m >= 1000 ? { value: (m / 1000).toFixed(2), unit: "km" } : { value: String(Math.round(m)), unit: "m" };
}

function HealthOverview({ health }: HealthOverviewProps) {
  const distance = health.distanceMeters !== undefined ? formatDistance(health.distanceMeters) : null;
  const extras: { label: string; value: string; unit: string }[] = [
    health.oxygen !== undefined && { label: "Saturasi Oksigen (SpO2)", value: String(Math.round(health.oxygen)), unit: "%" },
    health.temperature !== undefined && { label: "Suhu Tubuh", value: health.temperature.toFixed(1), unit: "°C" },
    health.hrv !== undefined && { label: "HRV", value: String(Math.round(health.hrv)), unit: "ms" },
    health.steps !== undefined && { label: "Langkah Hari Ini", value: health.steps.toLocaleString("id-ID"), unit: "langkah" },
    distance && { label: "Jarak Hari Ini", value: distance.value, unit: distance.unit },
    health.caloriesKcal !== undefined && { label: "Kalori Hari Ini", value: Math.round(health.caloriesKcal).toLocaleString("id-ID"), unit: "kkal" },
  ].filter((x): x is { label: string; value: string; unit: string } => Boolean(x));

  const hr = heartRateStatus(health.heartRate);
  const activity = activityStatus(health.activity);
  const sleep = sleepStatus(health.sleep);
  const risk = riskStatus(health.risk);

  return (
    <>
    <WearableFreshness lastDataAt={health.lastDataAt} />
    <Card
      className="mb-6 grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
      aria-label="Ringkasan kondisi kesehatan lansia"
    >
      <div className="p-5">
        <p className="text-sm text-muted">Detak Jantung</p>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-serif text-3xl text-ink">{valueOrDash(health.heartRate)}</span>
          <span className="text-xs text-muted">{health.heartRateUnit}</span>
        </div>

        <Badge variant={hr.variant} className="mt-3">
          {hr.label}
        </Badge>
      </div>

      <div className="p-5">
        <p className="text-sm text-muted">Aktivitas</p>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-serif text-3xl text-ink">{health.activity}</span>
          <span className="text-xs text-muted">%, hari ini</span>
        </div>

        <Badge variant={activity.variant} className="mt-3">
          {activity.label}
        </Badge>
      </div>

      <div className="p-5">
        <p className="text-sm text-muted">Durasi Tidur</p>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-serif text-3xl text-ink">{valueOrDash(health.sleep)}</span>
          <span className="text-xs text-muted">{health.sleepUnit}</span>
        </div>

        <Badge variant={sleep.variant} className="mt-3">
          {sleep.label}
        </Badge>
      </div>

      <div className="p-5">
        <p className="text-sm text-muted">Tingkat Risiko</p>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-serif text-3xl text-ink">{health.risk}</span>
        </div>

        <Badge variant={risk.variant} className="mt-3">
          {risk.label}
        </Badge>
      </div>
    </Card>
    {extras.length > 0 && (
      <Card
        className="mb-6 grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-3 xl:grid-cols-6 xl:divide-y-0"
        aria-label="Metrik tambahan dari jam pintar"
      >
        {extras.map((x) => (
          <div key={x.label} className="p-5">
            <p className="text-sm text-muted">{x.label}</p>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="font-serif text-2xl text-ink">{x.value}</span>
              <span className="text-xs text-muted">{x.unit}</span>
            </div>
          </div>
        ))}
      </Card>
    )}
    </>
  );
}

export default HealthOverview;
