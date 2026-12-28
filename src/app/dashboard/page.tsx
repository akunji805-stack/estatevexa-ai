import { DashboardClient } from "@/components/DashboardClient";
import { listAllListings } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const listings = await listAllListings();
  return <DashboardClient initialListings={listings} />;
}
