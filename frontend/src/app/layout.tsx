import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { CartProvider } from "@/components/CartProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: "SheKitchen — Home-Cooked Food Ordering",
  description: "Order fresh, hygienic home-cooked meals from verified women home-chefs in your neighborhood.",
  openGraph: {
    title: "SheKitchen — Home-Cooked Food Ordering",
    description: "Order fresh, hygienic home-cooked meals from verified women home-chefs in your neighborhood.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <CartProvider>
            <Navbar />
            <main className="max-w-5xl mx-auto px-4 py-6 pb-20">{children}</main>
            <footer className="border-t border-stone-200 bg-white py-8 px-4">
              <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-xs text-stone-500">
                  © {new Date().getFullYear()} SheKitchen • Fresh home-cooked meals
                </p>
                <a
                  href="/chef/login"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-brand-700 text-xs font-semibold hover:bg-amber-100 min-h-[44px]"
                >
                  Own a Home Kitchen? Open Chef Portal
                </a>
              </div>
            </footer>
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
