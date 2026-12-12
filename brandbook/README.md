# AURA Brand Assets

Visual identity for OpenAURA — not shipped with the Python package. This directory
exists so contributors have the logo, colors, and slide templates in one place.

## Contents

- **AURA Brandbook.html** — interactive brand book: logos, palette, typography, voice,
  imagery. Open in a browser.
- **deck-stage.js** — animated slide / stage component used in the brandbook.

## Usage

These assets are for README graphics, presentations, and marketing. The runtime
package (`python/openaura/`) does not load anything from this directory.

## License

Brand assets are © OpenAURA contributors. Code in this directory is Apache-2.0 (same as
the rest of the repo); the visual marks (logo, name) are not licensed for third-party
use without permission.

## Reader logo

The blue circle and open book represent the person who reads the brief and makes
the decision. See [rule 10 of the manifesto](../MANIFESTO.md#10-humans-decide).

- [Horizontal logo](openaura-logo.svg) for the repository and package pages.
- [Reader mark](openaura-mark.svg) for square placements and the SVG favicon.
  Both SVGs use outlined shapes and adapt to the viewer's light or dark theme.
- [Fallback favicon](favicon.ico) contains 16 and 32 pixel images. The
  [Apple touch icon](apple-touch-icon.png) is 180 pixels square. Both have an
  opaque bone background so the pages stay visible on dark surfaces.
