# نواة — NAWA

An interface for a machine that does not exist: an orbital compute kernel, 550 km up,
answering Earth in 0.7 ms. Built as a single static site with no framework, no build
step and no external requests.

Open `index.html` in a browser. That is the whole installation.

```
index.html    the page and its copy
styles.css    design system, layout, motion, responsive rules
core.js       the particle core: WebGL, a 2D fallback, device tiering
app.js        the interface: reveals, counters, console, log, form
assets/fonts  IBM Plex Sans Arabic + IBM Plex Mono, subset, self-hosted
```

---

## 1. The core

One canvas, one draw call, ~2,600 points. Each point carries four attributes:

| attribute | meaning |
| --- | --- |
| `aStart` | where it flies in from (a wide, scattered cloud) |
| `aTarget` | where it belongs in the machine |
| `aMeta.x` | assembly delay, 0–1 |
| `aMeta.y` | point size |

The geometry is drawn, not scattered. A lat/long lattice of 34 meridians gives a
wireframe sphere; three tilted great circles at radius 1.13 give the gyroscope; a tick
line runs pole to pole; a small cluster sits at the centre so the core has weight. That
is why it reads as an engineered object instead of a galaxy.

The vertex shader does the assembly:

```glsl
float p = clamp((uProgress - aMeta.x) / max(0.05, 1.0 - aMeta.x * 0.7), 0.0, 1.0);
p = 1.0 - pow(1.0 - p, 3.0);            // ease-out cubic
vec3 pos = mix(aStart, aTarget * (1.0 + uDispersion * ...), p);
```

`uProgress` runs 0 → 1 over 2.2 s. Points with a later delay arrive later, so the shell
lands first and the orbits snap in after it. Everything else is uniforms: rotation
matrix, dispersion (the control panel's cohesion), spin, pulse, time.

Fragments are round points (`gl_PointCoord`, `discard` outside the circle), drawn with
additive blending (`SRC_ALPHA, ONE`), no depth test, no textures, `powerPreference:
'low-power'`. One `drawArrays` per frame.

## 2. Holding a frame rate on a mid-range Android

Four separate guards, in order of when they act:

1. **Tier at boot** — `hardwareConcurrency`, `deviceMemory`, `devicePixelRatio` and
   screen size choose the point count (1,500 / 2,600 / 4,200) and cap the pixel ratio
   (1.35 / 1.75 / 2.0) before a single buffer is uploaded.
2. **Probe the first two seconds** — if more than a third of the first 120 frames run
   longer than 34 ms, the canvas drops to 1× pixel ratio and reallocates. Once only.
3. **Draw only what is on screen** — an `IntersectionObserver` stops the loop when the
   hero leaves, `visibilitychange` stops it when the tab hides, and the scroll handler
   does the same check again in case the observer never reported.
4. **No WebGL, no problem** — if the context or shaders fail, a Canvas2D renderer draws
   the same geometry at 900 points, and if that fails too the canvas hides and the CSS
   halo carries the hero alone.

Everything animated is `transform`, `opacity` or a canvas uniform. No layout is read or
written in the scroll handler; it is throttled to one `requestAnimationFrame`.

## 3. `prefers-reduced-motion`

When the user asks for less motion: the core draws exactly one frame and never loops,
every reveal is already visible, the CSS animations and transitions collapse to
0.001 ms, and the scroll-linked tilt is skipped. Nothing becomes unreadable or empty —
the machine is simply still.

## 4. Typography and bidi

Self-hosted IBM Plex Sans Arabic (200/300/400/500) and IBM Plex Mono, subset to Arabic
and Latin, ~260 KB total as woff2. No Google Fonts request, no FOIT.

Arabic is never letter-spaced: tracking breaks the joins between letters. The Latin
labels are the opposite — uppercase mono at `letter-spacing: .18em` — which is where the
machine voice comes from.

The bidi detail that matters: a page-wide `dir="rtl"` will render `0.7 ms` as `ms 0.7`
unless each mono run is isolated. `.mono` uses `unicode-bidi: plaintext`, so a run keeps
its own direction while its block still aligns to the RTL page. Numbers keep their
units, and the layout stays Arabic.

## 5. The console is not a picture

The sliders and the pulse button in `#control` drive the hero core through
`setDispersion`, `setSpin` and `pulse`. Cohesion loosens the cloud, spin multiplies the
rotation, the pulse sends a radial wave through the points. The readout line and the
status word (`NOMINAL` / `DISPERSED` / `FAST`) are written from the same state, so the
panel never claims something the machine is not doing.

The access form validates the address, derives a queue number from it locally, and
stores nothing. The footer says so.

## 6. Accessibility

Real text in the DOM (the canvas is `aria-hidden`), a skip link, visible focus rings,
labelled range inputs with hints, `role="status"` on the form result, a logical heading
order, and a reduced-motion path. Contrast on the body copy clears AA against the
near-black ground.

## 7. Honesty

Every number on this page is invented, and the page says so twice: in the pulse section
and in the footer. It is a concept piece, not a product.

---

Fonts: IBM Plex Sans Arabic and IBM Plex Mono, © IBM, licensed under the SIL Open Font
License 1.1. Subsets were made with fontTools; the full families are at
<https://github.com/IBM/plex>.

The hosted preview mounts the same four files inside a small React wrapper so it can be
served by the viewer. That wrapper is not part of the site.
