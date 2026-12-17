import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Lexend_Deca } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

// Atkinson Hyperlegible was designed for low-vision readers; Lexend Deca for headings.
const body = Atkinson_Hyperlegible({ variable: "--font-body", subsets: ["latin"], weight: ["400", "700"] });
const head = Lexend_Deca({ variable: "--font-head", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "LendLoop: borrow what you need, lend what you don't",
  description: "Free tool sharing with neighbors near you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${head.variable}`}>
      <body>
        <ClerkProvider afterSignOutUrl="/">
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
