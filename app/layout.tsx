import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Planner",
  description: "Проекты, Гант и документы задач",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
