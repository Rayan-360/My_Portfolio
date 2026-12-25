# Rayan Shaik, portfolio

A personal portfolio set in a scroll-driven ink-wash painting. Plain HTML, CSS and JavaScript with WebGL2. No libraries and no build step.

## Run it

```
python -m http.server 4173 --directory public
```

Then open http://localhost:4173.

## How it is built

| File | What it does |
|---|---|
| `public/index.html` | All the content. It stays readable without WebGL or JavaScript. |
| `public/world.js` | Scenes, scrolling, navigation and the frame loop |
| `public/shaders.js` | GLSL for the paper, ink washes, grass, leaves and transitions |
| `public/paint.js` | Brush-stroke pictures drawn once at load: trees, traveller, gate |
| `public/wetink.js` | The wet ink simulation behind the painting in Skills |
| `public/loader.js`, `public/cursor.js` | The ink ring loader and the brush cursor |

Animations are reduced for visitors who ask for that in their system settings.

## Deploy

`vercel.json` serves the `public` folder as a static site.

The typeface is Yuji Syuku, used under the SIL Open Font License (`public/YujiSyuku-OFL.txt`).
