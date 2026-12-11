import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Reservas de turnos", template: "%s | Reservas de turnos" },
  description: "Reservá tu turno online y confirmalo por WhatsApp.",
};

export const viewport: Viewport = { colorScheme: "light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-gray-50 text-gray-900">
        <div className="flex-1">{children}</div>
        <footer className="border-t bg-white py-4 text-center text-sm text-gray-500">
          Desarrollado por{" "}
          <a
            href="https://www.piazaniboni.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-gray-800 underline"
          >
            piazaniboni.com
          </a>
        </footer>
      </body>
    </html>
  );
}
