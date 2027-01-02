# QNTM · Interface reference board

Use these in-repository examples as the visual baseline. Compare the same viewport, motion setting and data state across revisions.

| Surface | Source | Review focus |
| --- | --- | --- |
| Scanner | [Homepage](../apps/web/src/app/page.tsx) | Public disclosure and private alternative remain visible beside the input. |
| Hero | [Knot](../apps/web/src/components/qntm.tsx) | Drag both ways and use Home, End and arrow keys. The final angle stays visible after a drag. |
| Services | [Story](../apps/web/src/components/story.tsx) | Scroll forward and backward. Verify the knot, paths and rings correspond to the chapter links. |
| Workspace | [Dashboard](../apps/web/src/app/dashboard/workspace.tsx) | Filter by status and host, open a result and return. The filters do not alter coverage. |
| Results | [Sample](../apps/web/src/app/sample/page.tsx) and [report](../apps/web/src/components/report.tsx) | Compare the hybrid observation with the legacy TLS finding. Both can be true. |
| Brand | [Console styles](../apps/web/src/components/console.css) | Use the [design tokens](design-direction.md) and preserve readable focus indicators. |

## Review passes

- At 360px, check long hostnames, long cipher names and stacked controls. At 1440px, check the split metric and action panel.
- With motion reduced, try the slider and chapter links. Verify that hover alone does not rotate the knot.
- With no session, check sign-in or the unavailable screen. Use an isolated development instance for signed-in testing.
- Check an empty workspace, a read-only role, an inconclusive scan and a report without certificate evidence. Print a sample and inspect page breaks.
