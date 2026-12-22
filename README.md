# Wild Throttle

An original arcade racing game for the browser, in the spirit of late-90s road racers. Ten vehicles, five roads, eight songs. No build step and no server code: everything in `docs/` is the finished site.

## Play locally

    npm start

Then open http://localhost:8080. (Opening `index.html` directly will not work, because browsers block script modules from local files.)

## Put it online

**GitHub Pages**

1. Create a repository and push this folder to its `main` branch.
2. In the repository, open Settings > Pages.
3. Under "Build and deployment", choose "Deploy from a branch", then `main` and `/docs`.

**Cloudflare Workers**

    npx wrangler login
    npx wrangler deploy

`wrangler.jsonc` already points at `docs/`. Change `name` there to change the web address.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Drive | Arrows or WASD | Left stick, triggers |
| Drift | Space | A or right bumper |
| Gadget | X or Shift | X or B |
| Look back | B | Left bumper |
| Camera | C | Y |
| Reset car | R | Back |
| Next song | N | |
| Pause | P or Esc | Start |

Phones get on-screen buttons. Gas is automatic there unless you change it under Sound.

## Where things are

- `docs/js/track.js`: road layouts and terrain. Edit `pts` to reshape a road, then run `npm run check`.
- `docs/js/vehicles.js`: vehicle stats, models and gadgets
- `docs/js/world.js`: scenery, sky and weather
- `docs/js/car.js`: driving physics
- `docs/js/game.js`: race rules, rivals, traffic and police
- `docs/js/audio.js`: engine sounds and music, all synthesised
- `docs/js/main.js`: menus, HUD and saved settings
- `tools/autotest.js`: drives whole races automatically, for testing

Third-party files: three.js (MIT) in `docs/vendor`, Barlow Condensed (Open Font License) in `docs/fonts`. Their licences sit beside them.
