import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-rule print:hidden">
      <div className="frame flex flex-wrap items-center justify-between gap-y-3 py-5">
        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-semibold tracking-tight"
        >
          <svg
            width="34"
            height="36"
            viewBox="0 0 32 34"
            aria-hidden="true"
            className="text-signal"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          >
            <path d="M16 2 30 10 16 18 2 10Z M2 17l14 8 14-8M2 24l14 8 14-8" />
          </svg>
          PQC Scanner
        </Link>
        <nav
          className="order-last flex w-full justify-between gap-3 text-[13px] font-medium text-zinc-400 md:order-none md:w-auto md:gap-9 md:text-sm"
          aria-label="Main"
        >
          <Link href="/#scanner">Scanner</Link>
          <Link href="/#method">How it works</Link>
          <Link href="/#demo">Sample report</Link>
          <Link href="/#faq">FAQ</Link>
        </nav>
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-lg border border-rule bg-white/5 px-3 py-2 text-sm font-medium hover:border-signal"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            {[1, 9].flatMap((x) =>
              [1, 9].map((y) => (
                <rect
                  key={x + "-" + y}
                  x={x}
                  y={y}
                  width="6"
                  height="6"
                  rx="1.2"
                />
              )),
            )}
          </svg>
          Dashboard
        </Link>
      </div>
    </header>
  );
}
