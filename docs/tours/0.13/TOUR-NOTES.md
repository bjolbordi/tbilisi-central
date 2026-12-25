# Tbilisi Central 0.8 • local review

Choose **3D ტური** on the landing. **სივრცეები** opens the destination list. Every position in this illustrative model is provisional. It is not a station map or a route to follow in real life.

## Walkthrough

- Hold the primary mouse button and move right to look right, up to look up. Movement uses your current yaw. WASD walks and strafes, horizontal arrows turn, vertical arrows walk, Q/E tilt. Clicking and dragging interrupts a guided move. Touch retains grab-and-swipe and a separate thumbstick. No pointer capture outside a drag or desktop mouse acceleration changes.
- Walk into the square entrance, pass Alta on your right, and keep to the right of the centre staircase. Two walk-in clothing rooms lead to the lower gallery. The left lane in that passage goes down, the adjacent one returns. From the lower gallery face the escalators to come back up.
- The main right-hand escalator ascends to the hall. Turn right near the top to visit the bookshop. Continue down the hall to the ticket windows. Pass between the handrails to descend to the platform. Walk along it in either direction. Track access is blocked. The main descending lane returns to the entry concourse.
- The destination list also has entries for the lower trip, return trip and main descent. The gold action starts those rides. Reduced motion turns guided journeys into jumps and disables automatic carry, while manual walking remains available. The five bottom stops jump to key locations.
- Use the side-view shortcut or walk around either end outside. The flanks, facing platform wall and details of the surrounding plaza are conceptual. The camera does not enter the train or employee-only rooms.

## What the sources support

Checked during this 0.6 session. No external photographs, panoramas, maps or models were downloaded or embedded in this revision. Earlier locally stored material is covered by [the inherited asset log](ASSET-SOURCES.md).

| Evidence | Use and limits |
|---|---|
| [Operator's brand mix](https://tbilisicentral.ge/?ln=eng) | Identifies Station Square 2 and lists Alta, LC Waikiki, Terranova and Biblusi. The list may be old. No confirmation of right-side order, shop unit, current opening or floor was established from this page. |
| [Biblusi branch directory](https://www.biblusi.ge/contact) | Lists Tbilisi Central, third floor. The upper bookshop conveys that relationship only. The model does not assign an actual floor number or a verified connection to the ticket hall. |
| [Centre gallery](https://tbilisicentral.ge/gallery) | Existing files ending ae07c and ae090 show LC Waikiki and Terranova storefronts. ae0d6 shows bookshop signage. adfff shows the central escalators. adfb4 is the hall with ceiling rings and desks. The operator archive dates from 2017 or earlier as described in the project notes. It does not establish tenant adjacency. No permission for production reuse inferred. |
| [Passenger account on Yandex](https://yandex.com.ge/maps/org/tbilisi_passenger_station/128932114286/) | An October 2025 review describes a second entrance on the right as seen from outside. It does not establish the sequence of shops inside. No review text or photographs imported. |
| [Emily Lush's rail guide](https://wander-lush.org/train-from-tbilisi-to-yerevan/) | The 2026 guide describes a staircase from the platform up to the waiting and ticket area and an escalator near electronics. Used as qualitative evidence for a level change. It does not supply rise, run, platform number or door positions. |
| [GRS at Tbilisi main station, Superalbs, 1 February 2020](https://commons.wikimedia.org/wiki/File:Georgian_Railway_GRS_Class_at_Tbilisi_5.jpg) | Commons metadata identifies a Georgian Railway Stadler KISS arriving from Batumi. Listed CC BY-SA 4.0. Metadata only. No pixels reproduced or tracing performed. The modeled double-decker is an original approximation. Its dimensions, train length, colours, fittings and position are illustrative. |
| [Georgian Railway passenger contacts](https://www.railway.ge/en/contact-passinger/) | Operator contact lead for future confirmation. The virtual counters, screens and numbers are synthetic and give no live ticket information. |

The airport station, proposed projects and Central Park are excluded. The available material does not verify the full rear or side elevations. Unverified parts include the forecourt, lower market, floor heights and connections, shop interiors, ticket positions, platform, track alignment, street furniture, landscape and all dimensions. This is a stylized walkable interpretation. No photogrammetry or claim of photographic accuracy. The lower-level route and the right-side placement of clothing tenants are design choices. All graphical posters, clothes, figures, window reflections, stone and metal patterns, books and railway graphics added here are made in code. Brand use requires review.

## Replace or validate

- Ask the operator for a dated leasing plan and as-built sections with entrances, public stairs and escalator landings. Check units with tenants. Obtain permitted photos along both flanks, the rear approach and platform, paired with known distances. Railway staff should confirm passenger paths and where capture is permitted. Obtain current fixture and signage permissions before public release.
- Edit the extension in architecture.js. rooms6 contains camera positions. Label artwork and the procedural rail/retail meshes are generated at startup. Shader materials, camera, free-space rules and elevation transitions live in tour.js. Move collision bounds, presets and tests together with any geometry changes. The older file-based material sources remain replaceable via assets.cjs.
- The local WebGL scene batches adjacent geometry and skips groups outside the view. Hardware speed varies. Headless Chrome uses a software renderer, which cannot establish performance on a real phone.

## Local tests

From this directory run `node tests/paths.mjs` to check continuous paths through the collision and elevation functions. Run `node tests/smoke.mjs` for the browser sweep and `node tests/routes.mjs` for a focused desktop check. The latter two require installed Chrome. `tests/reproduce-v5.mjs` intentionally tests v0.5 against the new expectation and should fail its direction check. It does not write to v0.5.

## 0.7 exterior review

Use სივრცეები and scroll to ქუჩის ხედი, პანორამა მარცხნიდან or პანორამა მარჯვნიდან. The initial square camera is wider than the original and shows the repeated outer bays. See the 0.7 section of ASSET-SOURCES.md for which elements are illustrative.
