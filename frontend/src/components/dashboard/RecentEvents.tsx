import type { AnomalyHistoryItem } from "../../types/elderCare";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";

interface RecentEventsProps {
  items: AnomalyHistoryItem[];
  onViewAll: () => void;
}

const LEVEL_VARIANT = { Rendah: "info", Sedang: "warning", Tinggi: "danger" } as const;

/** Lima kejadian terakhir (anomali dan jatuh) untuk lansia yang sedang ditampilkan. */
function RecentEvents({ items, onViewAll }: RecentEventsProps) {
  const latest = items.slice(0, 5);
  return (
    <Card className="p-5">
      <h2 className="text-2xl font-semibold text-ink">Kejadian terakhir</h2>
      {latest.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Belum ada kejadian tercatat.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {latest.map((item) => (
            <li key={`${item.date}-${item.time}-${item.type}`} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-ink">{item.type}</p>
                <Badge variant={LEVEL_VARIANT[item.level]}>{item.level}</Badge>
              </div>
              <p className="angka mt-0.5 text-xs text-muted">
                {item.date}, {item.time}
              </p>
              <p className="mt-1 text-sm leading-5 text-muted">{item.description}</p>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" size="sm" className="mt-4" onClick={onViewAll}>
        Lihat semua riwayat
      </Button>
    </Card>
  );
}

export default RecentEvents;
