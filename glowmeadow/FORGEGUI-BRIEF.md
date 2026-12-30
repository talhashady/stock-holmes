# Glowmeadow: art brief for ForgeGUI

The game already works with art drawn in code. ForgeGUI images replace those drawings one by one; anything you skip keeps the current look. So you can stop at any point and the game still works.

## Spend credits in this order

| Priority | What | Why it matters | Credits (est.) |
|---|---|---|---|
| 1 | **Sprite sheet**: firefly, closed bud, open flower, grass tuft in one image | These appear on every board, every second of play | 1 |
| 2 | **Logo mark** (no text) | Home screen, app icon, portal icon | 1 |
| 3 | **Cover art** (landscape, no text) | The image people click on web portals and in stores | 1 |
| 4 | **Background** (optional) | Behind the home screen and the board | 1 |

The credit counts assume one image per generation. Check how ForgeGUI counts credits before you start.

**Why one sprite sheet:** generating the four game pieces together in one image keeps them in the same style (the "inconsistent results" problem), and costs one generation instead of four. I'll cut the sheet into separate files.

## Rules for every image

- **Style:** flat 2D vector game art, soft cel shading, clean shapes, cozy and calm, cute but not babyish.
- **Readable small:** the pieces show at about 40 to 60 pixels on a phone. Big simple shapes, no thin lines, no tiny details.
- **Colors (hex):**
  - Night sky: `#0a1230` to `#1b2b5c`
  - Firefly glow: `#ffd75e` (warm yellow), deeper `#ffb347`
  - Moonflower petals: `#f4f0ff` (pale moon white), center `#ffd75e`
  - Stems and leaves: `#7fb36a`
  - Grass tuft: `#bfe3a0`
- **Never:** text or letters, realistic or photo style, 3D render, a frame or border, a drop shadow under the sprite, purple gradients.
- **Background:** transparent for the sprite sheet and the logo.

## Do not generate (the code already does these better)

- The board, the colored meadow patches and their patterns
- Buttons, menus, icons, fonts and any text
- The glow halo around fireflies, the bloom animation and the red error glow (the code adds these on top of your sprites)

## Ready-to-paste prompts

### 1. Sprite sheet (most important)

> A game sprite sheet on a transparent background, 4 items in a 2 by 2 grid with plenty of empty space between them, each item centered in its own square. Top left: a cute firefly seen from above, wings spread, round body with a glowing warm yellow tail (#ffd75e). Top right: a closed white moonflower bud on a short green stem (#7fb36a), shaped like a teardrop. Bottom left: the same moonflower fully open, five rounded pale white petals (#f4f0ff) with a warm yellow center (#ffd75e), same stem. Bottom right: a small tuft of three soft green grass blades (#bfe3a0). Flat 2D vector game art, soft cel shading, bold simple shapes that read clearly at small sizes, consistent style across all four, no text, no border, no shadows, no background.

Size: square, at least 1024 by 1024.

### 2. Logo mark

> A simple game logo mark on a transparent background: one glowing firefly with a warm yellow light (#ffd75e) hovering just above an open pale white moonflower (#f4f0ff) with a yellow center, inside a deep night-blue circle (#0f1a40). Flat 2D vector, soft glow, bold shapes that still read at 48 pixels, centered, no text, no letters, no border.

Size: square, 1024 by 1024.

### 3. Cover art

> Key art for a calm puzzle game called Glowmeadow, no text: a quiet meadow at night seen from slightly above, the ground divided into soft patches of muted sage, lavender, dusk blue, wheat and rose. A few glowing fireflies hover over white moonflowers that are blooming where the fireflies are. A large soft moon in a deep blue sky (#0a1230 to #1b2b5c), tiny stars. Flat 2D vector illustration, soft light, cozy and peaceful, no characters, no text, no letters.

Size: landscape 1920 by 1080. Keep the left third calm so a title can be added later.

### 4. Background (optional)

> A soft night sky background for a mobile puzzle game: deep blue gradient (#0a1230 at the top to #1b2b5c at the bottom), a few faint stars, a soft hill line and dark grass silhouettes along the very bottom, a few tiny glowing fireflies near the edges. The middle must stay calm and empty because the game board sits on top. Flat 2D vector, no text, no moon in the center.

Size: landscape 2048 by 1536.

## After you generate

Send me the files, or put them in `glowmeadow/assets/`. I'll cut the sprite sheet, name the files, switch them on in `game.js`, check that every piece reads at phone size, and update the game.

File names the game expects:

| File | Content |
|---|---|
| `assets/firefly.png` | Firefly, square, transparent |
| `assets/moonflower-bud.png` | Closed bud, square, transparent |
| `assets/moonflower-open.png` | Open flower, square, transparent |
| `assets/grass.png` | Grass tuft, square, transparent |
| `assets/logo.png` | Logo mark, square, transparent |
| `assets/background.jpg` | Background |

The cover art isn't used inside the game; it's for the portal and store listings.
