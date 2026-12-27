"use client";

import { ecgStatusFor } from "../../lib/healthStatus";
import type { ElderCareData } from "../../types/elderCare";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import EcgTrace from "../ui/EcgTrace";

interface EldersOverviewProps {
  items: ElderCareData[];
  selectedId: string;
  onSelect: (id: string) => void;
  onViewDetail: (id: string) => void;
}

/** Kartu ringkas semua lansia yang dipantau, dengan status peringatan masing-masing. */
function EldersOverview({ items, selectedId, onSelect, onViewDetail }: EldersOverviewProps) {
  const needAttention = items.filter((item) => item.alert.hasAlert).length;

  return (
    <section className="mb-6">
      <Card className="p-6">
        <header className="mb-5">
          <h2 className="text-2xl font-semibold text-ink">Semua lansia yang dipantau</h2>

          <p className="mt-1 text-sm text-muted">
            {needAttention > 0
              ? `${needAttention} lansia memerlukan perhatian.`
              : "Tidak ada peringatan aktif pada semua lansia."}
          </p>
        </header>

        <ul className="-mx-6 -mb-6 border-t border-border">
          {items.map(({ elderly, health, alert }) => {
            const selected = elderly.id === selectedId;
            const status = ecgStatusFor(health, alert, elderly.wearableStatus === "Terhubung");
            return (
              <li
                key={elderly.id}
                className={`grid items-center gap-x-6 gap-y-3 border-b border-border px-6 py-4 border-l-4 border-l-transparent lg:grid-cols-[14rem_1fr_7rem_16rem] ${
                  status === "darurat"
                    ? "border-l-4 border-l-danger bg-danger/[0.04]"
                    : selected
                      ? "border-l-4 border-l-accent bg-accent/[0.04]"
                      : ""
                }`}
              >
                <div className="min-w-0">
                  <h3 className="truncate font-display text-xl font-semibold text-ink">
                    {elderly.name}
                  </h3>
                  <p className="text-sm text-muted">
                    {elderly.age > 0 ? `${elderly.age} tahun` : "Usia belum diisi"}
                  </p>
                </div>

                <div className="min-w-0">
                  <EcgTrace status={status} className="h-9" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {alert.hasAlert ? (
                      <Badge variant="danger">{alert.type}</Badge>
                    ) : (
                      <Badge variant="success">Tidak ada peringatan</Badge>
                    )}
                    <Badge variant={elderly.wearableStatus === "Terhubung" ? "success" : "neutral"}>
                      Wearable {elderly.wearableStatus}
                    </Badge>
                  </div>
                </div>

                <p className="angka text-3xl font-semibold text-ink">
                  {health.heartRate > 0 ? health.heartRate : "–"}
                  <span className="ml-1 font-sans text-sm font-normal text-muted">
                    {health.heartRate > 0 ? health.heartRateUnit : ""}
                  </span>
                </p>

                <div className="flex gap-2">
                  <Button
                    variant={selected ? "secondary" : "primary"}
                    size="sm"
                    onClick={() => onSelect(elderly.id)}
                    disabled={selected}
                    aria-label={`Tampilkan data ${elderly.name} di dashboard`}
                  >
                    {selected ? "Sedang ditampilkan" : "Tampilkan"}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onViewDetail(elderly.id)}
                    aria-label={`Lihat detail ${elderly.name}`}
                  >
                    Detail
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}

export default EldersOverview;
