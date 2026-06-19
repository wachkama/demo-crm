import { Suspense } from "react";
import { CustomerPortal } from "@/components/portal/CustomerPortal";
import { Skeleton } from "@/components/ui/skeleton";

export default function PortalPage() {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96 rounded-xl" />}>
      <CustomerPortal />
    </Suspense>
  );
}
