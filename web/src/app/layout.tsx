import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistration } from "./ServiceWorkerRegistration";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mes soins",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/icon-180.png" },
  appleWebApp: { capable: true, title: "Mes soins", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1f6feb",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr">
      <body>
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
