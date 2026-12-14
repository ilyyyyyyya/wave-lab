# Foam · Wave Lab

Orbit a breaking wave, cut through its crest or ride inside the barrel. Wave Lab is an interactive WebGL 2 ocean simulator from [Foam](https://foam.ilyyya.com/).

**[Open Wave Lab](https://wavelab.ilyyya.com/)**

Lovis Odin’s [Cloud Lab](https://cloud-lab-lovis.vercel.app/) inspired the camera controls, visual menus and cutaway view. [Explore the original Cloud Lab source](https://github.com/lovisdotio/cloud-lab).

[![Pipeline curling over a hollow barrel in Wave Lab](preview.jpg)](https://wavelab.ilyyya.com/)

## Explore

- **Breaks** shows five locations. Choosing a break restores its camera, light and wave settings.
- **Lighting** lets you see the current wave under seven different skies.
- **Wave info** shows a live cross-section, the direction from a surfer’s point of view and the height setting in the model. The text describes the real break.
- **Settings** brings together camera angles, speed, playback, height, curl, texture and spray. Reset wave restores the four wave controls. With Reduce Motion enabled, tap the centre of the screen to start. A manual pause holds the frame while you look around.
- On a phone, open **Settings** to switch between Orbit, Ride and Slice. On a larger screen you can switch at the top.
- In Orbit, drag to turn and scroll or pinch to zoom. In Ride, look around from water level. In Slice, drag sideways to move the cut along the crest. The O, R and S keys switch between these views.
- Drag along the thin white line at the bottom to move through the wave or the film.

## Five breaks in Wave Lab

Each scene illustrates one way the place can break. The camera follows a short stretch of wave in slow motion. The weather, scale and timing are artistic choices. There is no live buoy feed, forecast or surveyed bottom in the simulation.

| Break | What to watch | Reference |
| --- | --- | --- |
| Queen’s, Waikīkī | Foam spills down a gentle right while the face stays open. | [University of Hawaiʻi Sea Grant, table 1, row 1a](https://repository.library.noaa.gov/view/noaa/36614/noaa_36614_DS1.pdf#page=8) |
| Uluwatu, Bali | Outside Corner opens into a long, steep left. | [Surfers of Bali on the different sections](https://balicams.com/camera/uluwatu) |
| Pipeline, Oʻahu | A thick lip pitches clear of the face, forming a barrel. | [University of Hawaiʻi Sea Grant, table 1, row 7b](https://repository.library.noaa.gov/view/noaa/36614/noaa_36614_DS1.pdf#page=8) |
| Mavericks, California | A concentrated peak rises over the reef and bowls to the right. | [NOAA seabed survey](https://sanctuaries.noaa.gov/news/press/2007/pr041607_items.html) and [Surfline on the bowls](https://www.surfline.com/surf-news/mechanics-of-mavericks-california-big-wave-xl-wave-break/46358) |
| Jaws, Peʻahi, Maui | The centre breaks first, then both shoulders peel away. | [Caldwell and Aucan on focusing, page 2](https://www.waveworkshop.org/conferences/2004/Papers/K1.pdf#page=2) and [Peʻahi break guide](https://www.surf-forecast.com/breaks/Jaws) |

The Hawaiʻi field notes describe individual waves. The model uses them to distinguish spilling and plunging. A location can produce different shapes on different days.

The real-world size notes use local descriptions of [Queen’s](https://www.hawaiiansouthshore.com/blogs/waves-of-the-south-shore-series/surf-guide-series-queens-hawaii) and [Outside Corner](https://www.surfline.com/surf-news/spot-check-uluwatu/25739). Surfline gives preferred face heights of 8 to 20 ft at [Pipeline](https://www.surfline.com/surf-news/mechanics-how-pipeline-breaks-oahu-surf/40481) and over 20 ft at [Mavericks](https://www.surfline.com/surf-news/mechanics-of-mavericks-california-big-wave-xl-wave-break/46358), rounded to metres here. [NASA’s account of Jaws](https://science.nasa.gov/earth/earth-observatory/mauis-iconic-waves-149818/) describes an extreme of about 20 m.

### Water and whitecaps

Try Waterline at [Mavericks](https://wavelab.ilyyya.com/#mavericks), then at [Queen’s](https://wavelab.ilyyya.com/#queens). All five breaks use the same ocean renderer. The incoming swell, crossing wind waves and short ripples travel at different speeds. Each break’s default height sets the scale of those waves. Adjusting the height of the main breaker keeps the surrounding water moving continuously.

The design of [nanameru-dev’s Ocean](https://github.com/nanameru-dev/ocean-waves-cpp) inspired the three scales of water, whitecaps and backlighting. Wave Lab uses its own WebGL 2 implementation. In `spectrum.js`, 448 wave components fill three repeating patches. Each uses a whole number of cycles in space and time so the animation loops. Each frame reconstructs compression now and at two earlier instants to leave fading foam behind the steepest crests. The central breaker still follows the same cross-section as Slice. The spectrum and lighting are artistic choices.

## Save a film

Select Film, then Download. The browser renders all three shots from the beginning. Keep the tab open while the film saves. Cancel or Escape returns to your wave. If the browser blocks the automatic download, use the download link.

The silent film runs for 24 seconds at 24 frames per second. The window orientation at the start chooses 1920 × 1080 or 1080 × 1920. The encoder tries MP4 with H.264 first, then WebM with VP9 or VP8. Encoding requires WebCodecs and a compatible video encoder. The film stays on your device.

## How it works

main.js and view.js control the camera, timeline and film. guide.js holds the wave and lighting presets. lab-controls.js connects the menus to the simulation. Each preview comes from the WebGL scene.

While Wave info is open, inspect.js draws the current section and spray on a small canvas. A fixed 4 × 4 Bayer pattern turns shading into white dots on the glass. Scrubbing back to the same moment restores the same pattern.

Queen’s uses a gently sloping profile. The whitewater can run down the face without moving the entire crest or pulling the camera with it.

profile.js builds a cross-section from six connected cubic curves. A moving parameter controls the transition between an unbroken shoulder, a plunging lip and spent foam. The same curves drive the GPU mesh, spray emitters, camera and annotated section. The geometry is expressed in nominal wave heights. The 3D break has no fluid solver, surveyed seabed or prediction of a real break. ocean.js uses a procedural slope texture, animated surface displacement, directional scattering, sky reflections and a second camera at the sun. A depth map estimates how much water the sunlight has crossed to reach the face and spray. Light absorption is approximate. Opposite points of the falling sheet give a local estimate of its thickness. The barrel reflects a simplified opening to the sky.

The lip meets the water where the modelled tip crosses the receiving surface. Seven samples over the last tenth of a cycle drive a first splash, a delayed rebound and drifting patches of bubbles. Recomputing these samples from the playhead makes the effects repeatable when scrubbing and saving a film. The timing and strength are illustrative. The sequence draws on [laboratory measurements of plunging breakers](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/plunging-breakers-part-1-analysis-of-an-ensemble-of-wave-profiles/9DA630A5718361A3579618BB022B8F35).

At the end of the ride, each part of the crest tips over at a slightly different time. The barrel pinches shut, a low front of whitewater moves shoreward and the foam thins as the next swell arrives. In Ride the camera moves out onto the open shoulder as the wave closes. Queen’s keeps its gently spilling profile.

## Build

The repository includes the browser bundles. lab.js loads film-bundle.js only on the first save. sh build.sh uses the existing checkout’s esbuild, Three.js, Hugeicons and Mediabunny. It never installs anything. For a fresh checkout with no dependencies, verify the working directory and the package name before installing.

```sh
test "$(node -p "require('./package.json').name")" = wave-lab && npm install --prefix "$PWD"
node --test tests.mjs
sh build.sh
```

Vercel copies only the built bundles, page, stylesheet, assets and licences into dist. Open index.html directly for a local check. No development server is needed.

The earlier seven-chapter guide is preserved in commit `436c0de`.

## Licence

Wave Lab’s original code is available under the [MIT licence](LICENSE). Keep the copyright and permission notice with copies or substantial portions of the code.

The Foam wordmark and favicon are separate brand assets. Replace them with your own when publishing a different product. Three.js, Inter Tight and Mediabunny retain their [MIT](three-license.txt), [SIL Open Font](font-license.txt) and [MPL 2.0](mediabunny-license.txt) licences.

## References and credits

- Interface icons come from [Hugeicons Free](https://github.com/hugeicons/hugeicons) under its [MIT licence](hugeicons-license.txt). The wave cross-sections come from the simulation.
- Robert H. Stewart, [Shoaling Waves and Coastal Processes](https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_%28Stewart%29/17%3A_Coastal_Processes_and_Tides/17.1%3A_Shoaling_Waves_and_Coastal_Processes).
- Stefan Jeschke, Hermann Birkholz and Heidrun Schumann, [A procedural model for interactive animation of breaking ocean waves](https://dspace.zcu.cz/items/4ca43331-3d76-49df-a43f-fe5f2a548b06). Background for the procedural approach.
- [Mediabunny 1.66.7 source](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) handles encoding and packaging. The [MPL 2.0 licence](mediabunny-license.txt) is included.
