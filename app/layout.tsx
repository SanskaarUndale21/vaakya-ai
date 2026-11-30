import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Mukta, Noto_Sans_Kannada } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Display: a warm grotesque with character. Body: Mukta, designed in India, covers Latin and Devanagari.
// Kannada glyphs fall through to Noto Sans Kannada.
const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const body = Mukta({ variable: "--font-mukta", subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"] });
const kannada = Noto_Sans_Kannada({ variable: "--font-kn", subsets: ["kannada"], weight: ["400", "500", "600", "700"], preload: false });

export const metadata: Metadata = {
  title: "Vaakya.ai",
  description: "Daily speech practice for stroke survivors, in their own language.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2b3990" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f22" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${kannada.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster richColors position="top-center" toastOptions={{ style: { fontFamily: "var(--font-mukta)" } }} />
      </body>
    </html>
  );
}
