"use client";

import { useRouter } from "next/navigation";
import ActivityChart from "../components/dashboard/ActivityChart";
import AlertSummary from "../components/dashboard/AlertSummary";
import DayTimeline from "../components/dashboard/DayTimeline";
import ElderStage from "../components/dashboard/ElderStage";
import RecentEvents from "../components/dashboard/RecentEvents";
import WatchRail from "../components/dashboard/WatchRail";
import Footer from "../components/layout/Footer";
import TopNav from "../components/layout/TopNav";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import InlineNotice from "../components/ui/InlineNotice";
import QueryStateScreen from "../components/ui/QueryStateScreen";
import { useElderCareQuery, useEldersOverviewQuery } from "../hooks/useElderCareQuery";
import { useElderRealtime } from "../hooks/useElderRealtime";
import { useSelectedElder } from "../hooks/useSelectedElder";
import { useUIStore } from "../store/useUIStore";

function Dashboard() {
  const router = useRouter();

  const selectedActivityDay = useUIStore((state) => state.selectedActivityDay);

  const setSelectedActivityDay = useUIStore((state) => state.setSelectedActivityDay);

  const selection = useSelectedElder();
  const monitoringQuery = useElderCareQuery(selection.selectedId, !selection.isLoading);
  const overviewQuery = useEldersOverviewQuery();
  useElderRealtime(monitoringQuery.data?.elderly.id);

  if (monitoringQuery.isPending || monitoringQuery.isError || !monitoringQuery.data) {
    return (
      <QueryStateScreen
        query={monitoringQuery}
        pendingMessage="Memuat dashboard..."
        errorTitle="Gagal Memuat Dashboard"
        errorFallbackMessage="Gagal mengambil data dashboard."
        emptyMessage="Data dashboard belum tersedia."
      />
    );
  }

  const { elderly, health, activityHistory, alert, anomalyHistory } = monitoringQuery.data;
  const hasElder = Boolean(elderly.id);
  const overview = overviewQuery.data ?? [];
  const anyAlert = alert.hasAlert || overview.some((item) => item.alert.hasAlert);
  const railItems = overview.length > 0 ? overview : hasElder ? [monitoringQuery.data] : [];
  const goDetail = () => router.push(`/elderly?lansia=${encodeURIComponent(elderly.id)}`);

  return (
    <div className="min-h-screen bg-paper">
      <TopNav hasNotification={anyAlert} />

      <main className="min-w-0">
        <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">
          {!hasElder ? (
            <>
              <h1 className="mb-6 text-3xl font-semibold text-ink sm:text-4xl">
                Dashboard monitoring
              </h1>
              <InlineNotice variant="warning" className="mb-6">
                Belum ada lansia terdaftar, jadi data pemantauan belum tersedia. Daftarkan lansia
                dan perangkatnya untuk mulai memantau.
              </InlineNotice>
              <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-2xl font-semibold text-ink">Lansia yang dipantau</h2>
                  <p className="mt-1 text-muted">Belum ada lansia yang dipantau.</p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => router.push("/elderly/register")}
                >
                  Tambah data lansia
                </Button>
              </Card>
            </>
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[19rem_minmax(0,1fr)_21rem]">
              <WatchRail
                items={railItems}
                selectedId={selection.selectedId}
                onSelect={selection.select}
              />

              <div key={elderly.id} className="min-w-0 space-y-6">
                <div className="animate-fade-up">
                  <ElderStage
                    elderly={elderly}
                    health={health}
                    alert={alert}
                    onViewDetail={goDetail}
                  />
                </div>
                <div className="animate-fade-up" style={{ animationDelay: "90ms" }}>
                  <DayTimeline elderId={elderly.id} />
                </div>
                <div className="animate-fade-up" style={{ animationDelay: "180ms" }}>
                  <ActivityChart
                    activityHistory={activityHistory}
                    selectedActivityDay={selectedActivityDay}
                    onActivitySelect={setSelectedActivityDay}
                  />
                </div>
              </div>

              <div key={`kanan-${elderly.id}`} className="space-y-6">
                <div className="animate-fade-up" style={{ animationDelay: "120ms" }}>
                  <AlertSummary alert={alert} onViewDetail={goDetail} />
                </div>
                <div className="animate-fade-up" style={{ animationDelay: "220ms" }}>
                  <RecentEvents items={anomalyHistory} onViewAll={() => router.push("/riwayat")} />
                </div>
              </div>
            </div>
          )}
        </div>

        <Footer />
      </main>
    </div>
  );
}

export default Dashboard;
