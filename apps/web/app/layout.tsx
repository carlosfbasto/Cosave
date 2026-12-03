import type { Metadata } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { HideOnAdmin } from "@/components/hide-on-admin";
import { PendingActionRunner } from "@/components/pending-action-runner";
import { ComparisonBar } from "@/components/comparison/comparison-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ToastHost } from "@/components/toast-host";
import "./globals.css";

// Inter para texto y controles; Plus Jakarta Sans para títulos y precios (docs/DESIGN.md).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Base para las URLs absolutas de las vistas previas al compartir (imagen, enlace).
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:5300"),
  title: "COSAVE",
  description: "Búsqueda y coincidencia de propiedades",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${jakarta.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <HideOnAdmin><SiteHeader /></HideOnAdmin>
        {children}
        <HideOnAdmin><SiteFooter /></HideOnAdmin>
        <ComparisonBar />
        <ToastHost />
        <PendingActionRunner />
      </body>
    </html>
  );
}
