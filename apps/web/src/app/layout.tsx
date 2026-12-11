import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "THE OPERATOR · Command Center" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
