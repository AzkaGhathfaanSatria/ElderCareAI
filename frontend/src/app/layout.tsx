import type { Metadata } from "next";
import "../index.css";
import AlertWatcher from "../components/alerts/AlertWatcher";
import QueryProvider from "../providers/QueryProvider";

export const metadata: Metadata = {
  title: "ElderCare AI",
  description: "Sistem Monitoring Kesehatan Lansia",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>
        <QueryProvider>
          <AlertWatcher />
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
