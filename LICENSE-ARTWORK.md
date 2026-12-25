# Artwork licence

These files are adapted from other people's work, and are shared under the [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) licence (CC BY-SA 4.0). You may use and change them if you keep these credits, say what you changed, and share the result under the same licence.

## Flat body

File: `src/data-gen/flat-body.json`

Muscle map: Humanome (humanome.co), from Z-Anatomy and BodyParts3D, CC BY-SA 4.0

Changes: converted to one list of outlines for each muscle by `scripts/gen-exercises.mjs`.

## 3D body and icons

Files: `public/body3d.bin`, `public/body3d.json`, `public/icons/`

3D body: "Z-Anatomy — The libre 3D atlas of anatomy", CC BY-SA 4.0, based on "BodyParts3D, © The Database Center for Life Science". Adapted for Svitylo 3D Anatomy Atlas, then simplified for this app.

Changes: muscles grouped into the regions the app lights up, shapes simplified and packed by `scripts/gen-body3d.mjs`. The icons are pictures of that body, drawn by `scripts/gen-icons.mjs`.

## Exercise list

File: `src/data-gen/exercises.json`

This one is not artwork, and is under the MIT licence instead. It comes from [muscle-map](https://www.npmjs.com/package/muscle-map), which uses the names from [free-exercise-db](https://github.com/yuhonas/free-exercise-db). Changes: fields the app doesn't use were left out.

> Copyright (c) 2026 Humanome (the code; the shapes of the body are artwork under CC BY-SA 4.0, see ARTWORK.md)
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
