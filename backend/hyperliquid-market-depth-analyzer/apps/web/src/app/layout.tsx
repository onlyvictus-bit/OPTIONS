import Providers from "@/components/providers";
import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "DepthLens — Historical Liquidity Research",
  description:
    "Research historical Dhan and Hyperliquid order-book liquidity, depth and estimated execution costs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
