import type { Metadata } from "next";
import { WatchlistClient } from "@/components/WatchlistClient";

export const metadata: Metadata = {
  title: "Your list",
  description: "Your watchlist and everything you've rated on Marquee.",
};

export default function WatchlistPage() {
  return <WatchlistClient />;
}
