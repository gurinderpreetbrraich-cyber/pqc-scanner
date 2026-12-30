"use client";

import { useState } from "react";
import { useOrganization } from "@clerk/react";
import type { ScanReport } from "@/lib/api";

async function logoBytes(file: File) {
  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 2_000_000) {
    throw new Error("Use a PNG or JPEG logo smaller than 2 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 450 / image.width, 200 / image.height);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Logo processing unavailable.");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((png) => png ? resolve(png) : reject(new Error("Could not read logo.")), "image/png"));
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    image.close();
  }
}

export function ExportReport({ report }: { report: ScanReport }) {
  const { organization } = useOrganization();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const file = data.get("logo");
      const logo = file instanceof File && file.size ? await logoBytes(file) : undefined;
      const { reportPdf } = await import("@/lib/report-pdf");
      const bytes = await reportPdf(report, { name: String(data.get("brand")), color: String(data.get("color")), logo });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      link.download = report.host + "-tls-readiness.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith("Use a PNG") ? err.message : "Export failed. Check your logo or try again without one.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-6 border border-rule p-4 print:hidden">
      <summary className="cursor-pointer font-semibold text-signal">Export branded PDF</summary>
      <form onSubmit={download} className="mt-4 grid gap-4 text-sm sm:grid-cols-[1fr_auto]">
        <label>Company name
          <input name="brand" required maxLength={48} defaultValue={organization?.name?.slice(0, 48) || "PQC Scanner"}
            className="mt-1 block w-full border border-rule bg-background p-2" />
        </label>
        <label>Accent color
          <input name="color" type="color" defaultValue="#0f766e" className="mt-1 block h-10 w-24" />
        </label>
        <label className="min-w-0">Optional logo · PNG or JPEG up to 2 MB
          <input type="file" name="logo" accept="image/png,image/jpeg" className="mt-2 block w-full file:mr-2 file:border file:border-rule file:p-2" />
        </label>
        <button disabled={busy} className="self-end bg-signal px-4 py-3 font-semibold text-white dark:text-zinc-950">
          {busy ? "Preparing…" : "Download PDF"}
        </button>
      </form>
      <p className="mt-3 text-xs text-foreground/70">Generated in this browser. Your logo stays on this device. Anyone with the file can read its contents.</p>
      {error && <p className="mt-2 text-sm" role="alert">{error}</p>}
    </details>
  );
}
