import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { CartProvider } from "@/components/CartProvider";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { SplashLoader } from "@/components/SplashLoader";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: "SheKitchen — Ghar ka Khana from Women Home Chefs",
  description: "Order fresh, hygienic home-cooked meals from verified women home-chefs in your neighbourhood.",
  openGraph: {
    title: "SheKitchen — Ghar ka Khana from Women Home Chefs",
    description: "Order fresh, hygienic home-cooked meals from verified women home-chefs in your neighbourhood.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jakarta.variable}`}>
      <body className="font-sans bg-cream text-cocoa">
        <ToastProvider>
          <CartProvider>
            <SplashLoader />
            <Navbar />
            <main className="max-w-5xl mx-auto px-4 py-6 pb-24 sm:pb-16">{children}</main>
            <footer className="border-t border-stone-200 bg-white py-10 px-4 mb-14 sm:mb-0">
              <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                <div>
                  <p className="font-serif text-lg font-bold text-cocoa">SheKitchen</p>
                  <p className="text-xs text-stone-600 mt-1">
                    Ghar ka khana from verified women home chefs in your neighbourhood.
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 text-xs font-medium text-stone-600">
                  <Link href="/" className="hover:text-chilli flex items-center">Browse Kitchens</Link>
                  <Link href="/orders" className="hover:text-chilli flex items-center">My Orders</Link>
                  <Link href="/auth" className="hover:text-chilli flex items-center">Customer Sign In</Link>
                </div>
                <div className="md:text-right">
                  <Link
                    href="/chef/login"
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-turmeric/15 border border-turmeric/40 text-cocoa text-xs font-bold hover:bg-turmeric/25 min-h-[44px]"
                  >
                    Own a home kitchen? Join as a Chef
                  </Link>
                </div>
              </div>
              <p className="max-w-5xl mx-auto text-[11px] text-stone-400 mt-6 pt-4 border-t border-stone-100">
                © {new Date().getFullYear()} SheKitchen • Handcrafted neighbourhood meals
              </p>
            </footer>
            <MobileBottomNav />
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
