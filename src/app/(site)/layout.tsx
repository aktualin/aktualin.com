import { Suspense } from "react";
import { getNavigation } from "@/lib/content";
import { getLinkGroups, getStrings } from "@/lib/settings";
import { SiteHeader } from "@/app/components/site-header";
import { SiteFooter } from "@/app/components/site-footer";

async function Chrome({ children }: { children: React.ReactNode }) {
  const [navigation, strings, utilityGroups] = await Promise.all([
    getNavigation(),
    getStrings(),
    getLinkGroups("UTILITY"),
  ]);
  const utilityLinks = utilityGroups.flatMap((group) => group.items);

  return (
    <>
      <SiteHeader navigation={navigation} strings={strings} utilityLinks={utilityLinks} />
      <div className="flex-1">{children}</div>
      <SiteFooter navigation={navigation} />
    </>
  );
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  // SiteHeader reads useSearchParams, so it must sit under a Suspense boundary
  // while the shell is prerendered.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <Chrome>{children}</Chrome>
    </Suspense>
  );
}
