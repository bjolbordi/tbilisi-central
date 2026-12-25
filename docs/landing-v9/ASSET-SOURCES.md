# Tbilisi Central 0.9 · review only

See [review-v9.md](review-v9.md) for the new directory, images and checks.

Read [TOUR-NOTES.md](TOUR-NOTES.md) first for 0.6 evidence, paths and controls. Earlier version sections below describe the inherited assets and prototype history.

Open index.html directly. Keep the sibling preview folders available. No build, network assets or backend required. For a new shoot, change film and photos in data.js and the sequence in app.js. Remove the foreground image from the frame template and the first-frame mask and clip rules when replacing the wide photograph.

## Exterior comparison

- Original [June 2010 view by Manfred Rackelhuhn](https://commons.wikimedia.org/wiki/File:Tbilisi_railway_station_june_2010.jpg), public domain per the [existing source audit](../landing-v2/ASSET-SOURCES.md). Original file and 2400 px derivative remain in ../landing/assets/commons. The unretouched derivative opens from the credit control and starts the gallery.
- foreground.jpg is a JPEG export of an OpenAI image edit of an 800 × 600 reference from that derivative. Requested removal of vehicles only. Comparison showed differences in lettering, railings and reconstructed pavement and entrances. The page overlays the real 2400 px image through 70% of the height, except for vehicle areas around the approach. The road, wall, lower entrance strip and two small ramp areas use generated pixels. These are illustrative and cannot be verified one-to-one. CSS adds colour, shadows and responsive sky/ground fades. Do not use the generated file by itself as documentary photography.
- Both lateral ends are outside the historic photograph. No side elevation was added. A current, rights-cleared wide shot from farther back showing both ends and clear approaches is needed. The historic signs are not current tenant evidence.
- The second angle is an actual tighter frontal view from tbilisicentral.ge's 2021 video at 8.04 seconds. This shows different signage and framing. Motion uses zoom and dissolves between stills, without synthesizing intermediate viewpoints.
- Atrium is the enlarged 2017 archive image in ../landing-v2/assets. Hall and gallery references in data.js use the original tbilisicentral.ge gallery downloads from ../landing/assets/site-gallery. Dates refer to upload, not necessarily capture. Photographer, owner permission and any necessary releases for video and gallery material remain unconfirmed. Replace with cleared high-resolution images before publication.
- The header mark is a new concept based on the stepped roof silhouette. It is not an approved brand asset. Inline icons combine existing preview paths and new drawings. No MotionSites assets used.
- Directory entries inherit the old search keys. brands.js supersedes legacy display data for floor labels, contact details and hours.

## Local check

Run `node preview/landing-v9/tests/smoke.mjs` from the project root with existing Node 22+ and Chrome on macOS. Adapted from the v0.3 test harness. Screenshots go to a temporary folder by default. No live transactions or external link visits.

## 3D review and evidence log · 19 December 2026 workspace snapshot

The walkable model in tour.js is an original, manually coded WebGL interpretation of a short section. No measured plan, BIM or point cloud was available. The sign, horizontal tower bands, fins, glazing and flagpoles refer to the two exterior sources above, from different years. The silhouette is simplified. The actual approach ramp and ends of the complex are unresolved. The entrance is a design assumption.

The glass roof grid, shops facing the atrium, central steps and flanking escalators refer to official archive image 594be76d421aa90d987adfff.jpg. The ring ceiling, upper glazing, desks and benches refer to 594be76b421aa90d987adfb4.jpg. The walk connects these spaces for demonstration. It compresses levels and does not establish their real order, direction, height, travel time or accessibility. Some retail spaces are shallow bays with photographic back walls. See the 0.5 exceptions below. The track overlook, canopy, train, horizon, paths and sign locations are schematic. No unobserved wall is claimed to reproduce a real elevation. Do not use this for wayfinding.

### Sources checked

- [Centre gallery](https://tbilisicentral.ge/gallery) at Station Square 2. Public gallery index checked and existing local photos reviewed. June 2017 archive per earlier notes. The six legacy embedded shop textures in textures.js are unchanged JPEG bytes from ../landing/assets/site-gallery, in order ending ae09a, ae0ae, ae0c2, ae0d1, ae07c, ae0d6. Replace the six data URLs in order to swap textures. Only the second legacy image remains active in 0.6. Copyright, brand clearance and any necessary releases remain outstanding. No new photo editing was performed for v0.4.
- [Georgian station history](https://ka.wikipedia.org/wiki/თბილისის_ცენტრალური_სადგური) distinguishes the 1988 structure from earlier stations and dates the shopping centre opening to 2010. Historical context only. No article text or imagery reused.
- [Modernism architecture cards, station entry](https://chesspalaceandalpineclub.ge/wp-content/uploads/2021/05/Modernism-cards_-ENG_-merged-1.pdf#page=36) describes a historical drawing with a broad roof and curving approach. No current measured geometry established. No reproduction rights assumed.
- [Platform photograph](https://commons.wikimedia.org/wiki/File:Tbilisi_railway_station_platforms.jpg), My another account, 3 May 2016, CC0 according to Commons. Metadata checked, full image not visually verified or used. Confirm sightline and current conditions before adopting.
- [360Cities listing](https://www.360cities.net/image/railway-station-tbilisi-central-in-tbilisi-georgia), Ilia Zakaraia, taken 18 May 2011. The indexed listing identifies Tbilisi Central. Commercial licensing requires contacting 360Cities. Panorama itself unavailable for inspection, no embed or extraction.
- [Google Maps station search](https://www.google.com/maps/search/Tbilisi+Central+Railway+Station) did not expose photos, dates or a verifiable Street View walkthrough here. No Google imagery used. [Zahesi viewer](https://zgpower-zahesi.deed.page/#cover) was inaccessible. Interaction follows the supplied description. No content copied.
- Searches in Georgian and English for station plans, measured drawings and floor layouts including operator and railway domains did not yield a verified current as-built set. No airport, Central Park or competition assets used.

### What the operator can supply

For a faithful replacement obtain dated as-built plans and sections, floor heights, column grid, entrances and ramp profiles, tenant boundaries, escalator endpoints and directions, hall-to-platform access and approved rail-side sightlines. Request matched, rights-cleared exterior angles, a level-by-level 360 capture with known camera positions, survey control distances, and current shop and hours records. Check with the building operator and Georgian Railway before any new capture or publication.

### Review controls

Use 3D ტური, then the gold action or the five destination buttons. WASD moves, arrows walk or turn, Q/E pitch and drag looks around. On touch use the stick and swipe. The right escalator carries forward and the left back. Reduced motion disables automatic carry and makes guided travel instant. Esc exits. The model needs WebGL. No external engine, installation, credentials or asset service. The headless test uses Chrome's software WebGL option only in a temporary profile. Physical device GPU performance and screen-reader output still require review.

## 0.5 · walk-in retail and exterior materials

The 0.4 preview remains separate. The photographic landing is unchanged. Choose 3D ტური and then alta ↗, or turn right in the lower concourse. The inspection control cycles between a desktop station, a laptop, tower cases, a shelf and the opposite TV bay. These are preset camera positions inside the same scene. Walking and looking remain available. Other shop signs can be archive images and do not always lead to a walkable unit.

### New uses of local photos

- The 2010 Commons exterior supplies part of the glass band. The illuminated Georgian tower sign comes from the owner's 2021 video frame. Combining these two dates is illustrative. Mapped UV crops, lighting and texture filtering alter their appearance. Embedded poles, flags or signs may overlap modeled details. This is not a surveyed facade or a representation of a single date.
- [Centre archive](https://tbilisicentral.ge/gallery) image [594be76e421aa90d987ae05e.jpg](../landing/assets/site-gallery/594be76e421aa90d987ae05e.jpg), June 2017 archive per the project audit. It shows an older Altaokay entrance. The white illuminated fascia, red uprights and side graphic are based on this view. The side graphic uses a crop from the file. The header lettering is a typographic reconstruction. No confirmation of current branding, location, stock or store geometry. No endorsement implied.
- The second electronics room uses the existing ae0ae archive texture at its back. Its identity and layout are intentionally unspecified. Both retail layouts, the window and entrance geometry, lighting, plaza paving, benches, bollards, crossing and fixtures are design approximations. Do not use for directions or construction.
- The desktops, laptop shells, illustrated screens, keys, mice, towers, display furniture, packaging and lighting are procedural. They are not scans, live products or actual price information. No new generated photographs or uploads. All rights limitations above apply, particularly the need for owner, photographer and trademark clearance before public use.

### Updating the prototype

Replace the three inputs listed in assets.cjs and run `node assets.cjs` in this folder to rebuild materials.js from local bytes. Review crop coordinates in tour.js whenever compositions change. The offline atlas avoids browser file-origin texture restrictions. The full-screen tour uses WebGL and no installed dependencies. For true 1:1 reconstruction add calibrated facade photos and measurements, survey the forecourt and ramps, and capture store elevations, aisles and fixture dimensions with current permission. Check exterior and retail positions against a dated plan before removing the approximation label.

## 0.7 · Station Square

The 2010 photograph shows the fascia continuing past both image edges, the stepped tower, flagpoles, split street lamps, retaining wall, road and planted strip. The 2021 frontal frame shows the illuminated sign and tower bands. See the original source and clearance notes above. Additional UV crops in tour.js map the upper concrete bands from the same 2021 image. Any hotel lettering is archival. No new external photos or AI edits were added. The original landing composite is unchanged.

The main facade span increases from roughly 46 to 69 design units, with repeated structural bays and relocated flanks. This 50% increase is a visual choice, not a measured ratio. The central portal, existing shops and rail hall keep their previous scale. No claim about the rooms behind the new bays. The road layout, trees, pavement, planters, buildings and hill profiles are original illustrative scenery based on the character of the square. They are not a geolocated reconstruction. A complete current panorama from the opposite pavement, lateral elevations, a survey of the approach ramp, curb heights and footprint dimensions would replace these assumptions.

square.js generates the surrounding meshes. tour.js renders a procedural sky and a fixed directional sun, with a static 2048 px light-space depth map. The lighting is artistic and does not represent a specific local time. The presets in architecture.js include street level and left/right panoramas. The main walk lowers the camera from a wide establishing position to walking height. Use node tests/square.mjs for local Chrome checks and node tests/paths.mjs for path regression checks.

## 0.8 · Site design and content

The landing preserves the retouched hero composite and the archive photos used in 0.7. No new photos, remote fonts or third-party UI kits were added. The menu and scene photography uses the existing gallery files. The last scene shows an archive view of the atrium, not a period photograph for each year. The store, rail, gallery, pin, map, timeline, category and 3D orbit symbols are drawn in index.html. The original warm lettering in real photographs and 3D scene materials remains intact.

- [Tbilisi Central](https://tbilisicentral.ge/) gives Station Square 2 and the operator contact phone and email. [Wander-Lush's rail guide](https://wander-lush.org/tbilisi-to-zugdidi-train/) identifies Station Square as the adjoining metro station. Directory counts are calculated from the provisional sample only. Verify tenants, hours and floors before publication.
- [Georgian Railway passenger service](https://www.railway.ge/en/contact-passinger/) confirms 1331 and railway@railway.ge. The [official schedule](https://gr.com.ge/ka/schedule) and [ticket website](https://gr.com.ge/) open outside the preview. No live schedules, seat availability or prices are asserted.
- [Georgian station history](https://ka.wikipedia.org/wiki/თბილისის_ცენტრალური_სადგური) is the secondary source for the short original historical summaries on 1872, 1988 and 2010. The first date refers to the station's opening, not the present building.
- The tour model, route data and all geometry are inherited from 0.7. The tour is provisional and must not be used for wayfinding. Only interface elements and route labels have been restyled. Native scrolling remains active. Operating systems may hide scrollbars when idle or override their colors.

For local checks use tests/site.mjs (story and navigation), tests/access.mjs (keyboard and viewport checks), tests/smoke.mjs (navigation and 3D controls), and tests/paths.mjs (walkable paths). Browser tests require installed Chrome and use temporary local profiles.
