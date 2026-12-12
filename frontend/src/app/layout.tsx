import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { CartProvider } from "@/components/CartProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "SheKitchen — Home-Cooked Food Ordering",
  description: "Order fresh, hygienic home-cooked meals from verified women home-chefs in your neighborhood.",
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
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
