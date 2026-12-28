import Link from "next/link";
import { WorkspaceClient } from "@/components/WorkspaceClient";
import { getListingById } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const listing = await getListingById(id);

  if (!listing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          Listing Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This draft may have been deleted or does not exist.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return <WorkspaceClient initialListing={listing} />;
}
