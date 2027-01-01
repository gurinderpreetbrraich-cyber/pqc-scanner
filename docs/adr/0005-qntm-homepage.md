# QNTM homepage motion

The public scanner must remain usable independently of the service animation.
The homepage uses native scrolling and a local sequence of WebP frames.
The global animation layer skips this route so that it cannot move the sticky
canvas or intercept scrolling. The scan form keeps its existing API and report
navigation. Sample reports and plan descriptions use local dialogs only.

The sequence adds about 2.3 MB if viewed in full. Load nearby frames when the
story approaches the viewport. Reduced motion and data saving default to three
static poses. To replace the sequence, keep the 640px square frames numbered
0 through 80 with the three chapter poses at 0, 40 and 80.
