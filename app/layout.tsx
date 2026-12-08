import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/shell";
import { Providers } from "@/components/providers";
export const metadata: Metadata = { title: "EVENTRA | Trade the event", description: "Macro conviction, priced on Solana devnet." };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body><Providers><Shell>{children}</Shell></Providers></body></html>; }
