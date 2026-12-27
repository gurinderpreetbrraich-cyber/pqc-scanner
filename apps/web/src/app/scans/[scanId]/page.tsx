import { ScanPageClient } from "@/components/scan-page-client";

export default async function ScanPage(props: PageProps<"/scans/[scanId]">) {
  const { scanId } = await props.params;
  return <ScanPageClient scanId={scanId} />;
}

export const instant = false;
