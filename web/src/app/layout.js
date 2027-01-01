import { Geist_Mono, Host_Grotesk } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import TopProgress from "@/components/TopProgress";

// Host Grotesk: a neo-grotesque (the Swiss / Helvetica family of typefaces), for all text.
// Geist Mono: for numbers, code and small labels.
const hostGrotesk = Host_Grotesk({ variable: "--font-host-grotesk", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata = {
  title: "Tracewise — every AI call, in plain sight",
  description: "See what your app asked the AI, what came back, how long it took and what it cost. Free and open source.",
};

// Runs before the page paints: applies the saved light/dark choice (see ThemeToggle).
const themeScript = `try{if(localStorage.getItem("tw-theme")==="light")document.documentElement.classList.add("light")}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${hostGrotesk.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* suppressHydrationWarning: browser extensions (Grammarly etc.) add attributes to <body> */}
      <body suppressHydrationWarning className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <TopProgress />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
