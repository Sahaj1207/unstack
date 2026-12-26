# Unstack

**Try it: https://unstack-bay.vercel.app**

Paste a link. The site is photographed layer by layer, bursts apart in 3D, and every part shows its fonts, colours, spacing and code.

If the site draws a 3D scene with Three.js, the real scene is copied too. Press **Take the 3D scene apart** to burst it into its objects, spin it and click any object.

No API key and no paid service.

## Run it on your computer

The online version is free but small. Run it yourself for very heavy sites, longer pages and sharper pictures.

You need [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/Sahaj1207/unstack.git
cd unstack
npm install
npm start
```

Then open http://localhost:4321. The first install also downloads a hidden Chromium browser, so it takes a few minutes.

On Windows, without Git: press **Code**, then **Download ZIP**, extract it and double-click `start.bat`.

To take apart a site you are building on your own computer, allow local addresses:

- Windows PowerShell: `$env:ALLOW_LOCAL=1; npm start`
- Mac or Linux: `ALLOW_LOCAL=1 npm start`

## How it works

| File | Job |
|---|---|
| `server.js` | Serves the page, queues links one at a time, keeps results for a day in `data/` |
| `api/` | The hosted version of the server, for Vercel |
| `guard.js` | Refuses private and internal addresses |
| `capture.js` | Opens the site in Chromium and photographs each layer |
| `scene3d.js` | Listens for Three.js scenes, waits for them to finish loading, copies their objects |
| `public/model.js` | The 3D burst viewer |
| `live.js` | Holds the page's clock, so heavy 3D scenes can be photographed and filmed one frame at a time |
| `motion.js` | Opens the site a second time with motion on, and notes what its scripts move |
| `inpage.js` | Runs inside the site: finds the parts by rule and measures them |
| `grab.js` | Runs inside the site: copies each part's structure, styles and hover effects |
| `public/component.js` | Turns a copied part into HTML, React, Tailwind or a whole page, and checks it is safe to show |
| `public/lab.js` | The playground and the mashup |
| `public/app.js` | The 3D stage and the side panel |

To improve a wrong name, edit `nameSection` or `namePart` in `inpage.js`, delete that site's folder in `data/`, and paste the link again.

## What you can do with a part

- **Playground:** open it as real code, click any piece, change its words, colours, corners and spacing, then copy your version
- **Mashup:** collect parts from different sites and arrange them into one page. It bursts apart in 3D too, and downloads as one HTML file

## What it reads

- **Parts:** each part's look, and working code for it as HTML, React, Tailwind or CSS, hover effects included
- **Motion:** animations and hover effects from the stylesheets, and what scripts move on load and on scroll, with a Play button. Script movements can be copied as CSS
- **Style:** the site's colours, type, spacing and corners, ready to copy as CSS variables
- **Built with:** frameworks, site builders and tools that leave a clear mark on the page (`deep.js`)

All of it comes from what the browser already receives. Server code can't be seen.

## Limits

- Sites that need a sign-in or refuse automated visits won't open. The tool says so and does not try to get around it.
- Only the first 14,000 pixels of a page are used, and at most 260 parts.
- A 3D scene or canvas is drawn live by a script, so it has no code to copy. It is kept as pictures, one for each section it shows behind, and up to three (eight on your computer) become short looping films. Three.js scenes can also be burst into their objects; scenes made with other tools (Unity, Babylon.js, plain WebGL) can't yet.
- What a scene does only after a click or a key press isn't recorded.
- A video becomes one still picture.
- 3D models can be looked at but not downloaded: they belong to their creators.
- Custom shader effects aren't copied, so a 3D object may look plainer than on the site.
- Copied code keeps the structure, styles and hover effects. Photos, logos and long texts become placeholders, because they belong to the site. Features run by the site's own scripts, such as search, don't come along.
- Only the wide layout is read, so the small-screen rules in copied code are worked out, not copied.

## Putting it online

The repo is ready for [Vercel](https://vercel.com): import it and deploy, with no settings to change. `api/teardown.js` runs one capture per request with a small Chromium and streams the result straight back. The files stay in the server's temporary folder for a few minutes, so a visitor whose connection drops can carry on, and are then replaced or thrown away with the server.

The hosted version is lighter than the one on your computer: pages are cut at 10,000 pixels, pictures are less sharp, very large 3D scenes are trimmed, and each visitor gets a few captures every ten minutes.

## Please use it fairly

Unstack is for learning and prototyping. The designs you take apart still belong to the people who made them.

Built by [Sahaj](https://github.com/Sahaj1207), with Claude.
