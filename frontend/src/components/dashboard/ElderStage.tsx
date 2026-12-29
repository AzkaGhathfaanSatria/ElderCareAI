import {
  activityStatus,
  ecgStatusFor,
  riskStatus,
  sleepStatus,
  valueOrDash,
} from "../../lib/healthStatus";
import { useBaruBerubah, useCountUp } from "../../lib/useCountUp";
import type { AlertData, Elderly, Health } from "../../types/elderCare";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import EcgTrace from "../ui/EcgTrace";

interface ElderStageProps {
  elderly: Elderly;
  health: Health;
  alert: AlertData;
  onViewDetail: () => void;
}

/** Layar utama satu lansia: nama, garis detak besar dengan detak jantung, lalu angka vital pendukung. */
function ElderStage({ elderly, health, alert, onViewDetail }: ElderStageProps) {
  const status = ecgStatusFor(health, alert, elderly.wearableStatus === "Terhubung");
  const activity = activityStatus(health.activity);
  const sleep = sleepStatus(health.sleep);
  const risk = riskStatus(health.risk);

  const bpm = health.heartRate > 0 ? Math.round(health.heartRate) : 0;
  const bpmShown = Math.round(useCountUp(bpm));
  const bpmBaru = useBaruBerubah(bpm);
  const oksigen = health.oxygen && health.oxygen > 0 ? Math.round(health.oxygen) : 0;
  const oksigenShown = Math.round(useCountUp(oksigen));
  const oksigenBaru = useBaruBerubah(oksigen);
  const berdenyut = bpm > 0 && status !== "offline";

  const cells = [
    {
      label: "Oksigen darah (SpO2)",
      value: oksigen > 0 ? `${oksigenShown}%` : "–",
      baru: oksigenBaru,
      badge: null,
    },
    { label: "Aktivitas hari ini", value: `${health.activity}%`, badge: activity, baru: false },
    {
      label: "Durasi tidur",
      value: `${valueOrDash(health.sleep)} ${health.sleep > 0 ? health.sleepUnit : ""}`,
      badge: sleep,
      baru: false,
    },
    { label: "Status risiko", value: health.risk, badge: risk, baru: false },
  ];

  return (
    <Card
      variant={status === "darurat" ? "alert" : "default"}
      aria-label={`Kondisi ${elderly.name}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h1 className="text-4xl font-semibold text-ink sm:text-5xl">{elderly.name}</h1>
          <p className="mt-1 text-muted">
            {elderly.age > 0 ? `${elderly.age} tahun` : "Usia belum diisi"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={elderly.wearableStatus === "Terhubung" ? "success" : "neutral"}>
            Wearable {elderly.wearableStatus}
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={onViewDetail}
            aria-label={`Lihat data lengkap ${elderly.name}`}
          >
            Data lengkap
          </Button>
        </div>
      </header>

      <div className="kertas-ekg mt-5 grid items-center gap-x-6 border-y border-border px-5 py-4 sm:grid-cols-[auto_1fr]">
        <p
          className={`angka flex items-center gap-3 rounded-md text-7xl font-semibold leading-none text-ink ${
            bpmBaru ? "animate-kedip" : ""
          }`}
        >
          {bpm > 0 ? bpmShown : valueOrDash(health.heartRate)}
          <span className="font-sans text-base font-normal text-muted">{health.heartRateUnit}</span>
          {berdenyut && (
            <svg
              viewBox="0 0 24 24"
              className="size-7 shrink-0 animate-denyut"
              style={{
                animationDuration: `${Math.min(Math.max(60 / bpm, 0.3), 2)}s`,
                color:
                  status === "aman"
                    ? "var(--color-safe)"
                    : status === "waspada"
                      ? "var(--color-warn)"
                      : "var(--color-danger)",
              }}
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 21C12 21 3 14.5 3 8.5A4.5 4.5 0 0 1 12 6.5A4.5 4.5 0 0 1 21 8.5C21 14.5 12 21 12 21Z" />
            </svg>
          )}
        </p>
        <EcgTrace status={status} className="mt-3 h-20 sm:mt-0" />
      </div>

      <dl className="grid grid-cols-2 divide-x divide-border lg:grid-cols-4">
        {cells.map((cell) => (
          <div
            key={cell.label}
            className="border-border px-5 py-4 max-lg:[&:nth-child(n+3)]:border-t"
          >
            <dt className="text-sm text-muted">{cell.label}</dt>
            <dd
              className={`angka mt-1 w-fit rounded-md text-3xl font-semibold text-ink ${
                cell.baru ? "animate-kedip" : ""
              }`}
            >
              {cell.value}
            </dd>
            {cell.badge && (
              <dd className="mt-2">
                <Badge variant={cell.badge.variant}>{cell.badge.label}</Badge>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default ElderStage;
