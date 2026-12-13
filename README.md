# Foam · How waves work

[Open the interactive guide](https://wave-lab-ilya.vercel.app/) or open index.html on disk in a WebGL 2 browser. Seven short experiments follow wind, swell, travel, sets, shallows, breaks and boards. [Wave Lab](https://wave-lab-ilya.vercel.app/wave-lab) opens the simulator on its own. The old #waves link still works. The landing view is the reef. The guide runs independently of the forecast service and makes no forecast requests.

## Explore

- [Wind](https://wave-lab-ilya.vercel.app/#wind) shows wind building surface waves over a stretch of water. The amounts of chop and foam are illustrative.
- [Swell](https://wave-lab-ilya.vercel.app/#swell) follows a float and the water below it. Radius, height and horizontal motion are exaggerated. The loop neglects drift.
- [Travel](https://wave-lab-ilya.vercel.app/#travel) compares two groups from a fictional storm on the meridian south of Sri Lanka. Move the storm closer and compare arrivals. The clock compresses the later trip to 8.4 seconds, then holds for 1.6 seconds. The arcs convey direction and group speed. They omit currents, islands, coastal refraction and loss of energy.
- [Sets](https://wave-lab-ilya.vercel.app/#sets) adds two equal-amplitude swells. Drag the graph to the lull. Natural sets include more periods and directions.
- [Shallows](https://wave-lab-ilya.vercel.app/#shallows) calculates speed, wavelength and relative height over an idealised ramp in the chart. The ocean view illustrates the corresponding change in spacing with a compressed depth transition.
- [Breaks](https://wave-lab-ilya.vercel.app/#breaks) shows four possible shapes. Pause and drag the slice along the same crest. Each tap on the weather icon changes the light. Space toggles playback. O, R and S switch views.
- [Wave Lab](https://wave-lab-ilya.vercel.app/wave-lab) fills the window. Choose a wave to recall its camera and weather. Select Orbit to turn the scene or Ride to look around from water level. In Slice, drag sideways to move the cut. Drag along the thin white line at the bottom to scrub the wave or the film. Select the Foam logo to return to the guide.
- [Boards](https://wave-lab-ilya.vercel.app/#boards) shows four rotatable models. Each fits its viewport independently. Lengths, rails, rocker and fin configurations are examples.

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

## Save a film

In Wave Lab or Breaks, use the play triangle to watch the film. Download renders all three shots from the beginning, even during playback. Wave Lab is silent. In Breaks, turn on sound first to include the surf. Keep this tab open. Cancel or Escape returns to your wave without saving a partial video. Use the download link if your browser blocks the automatic download.

The film runs for 24 seconds at 24 frames per second. The window orientation at the start chooses 1920 × 1080 or 1080 × 1920. The encoder tries MP4 with H.264 and optional AAC first, then WebM with VP9 or VP8 and optional Opus. Encoding requires WebCodecs and compatible codecs on this device. An offline audio mix follows the same wave phase and camera cuts. No microphone, screen capture or uploads are involved.

## How it works

Settings, camera and controls live in main.js and view.js. guide.js holds the chapter text, presets and slider ranges. figures.js uses linear wave theory. T is period in seconds, g is 9.81 m/s², h is local depth in metres and k is wavenumber in radians per metre.

- The deep-water wavelength is gT²/(2π). Energy travels at group speed gT/(4π), half the crest speed. Travel times are distance divided by group speed.
- Two swells of periods A and B produce an interval of AB/|A − B| between envelope maxima.
- The depth solver uses Newton iteration on ω² = gk tanh(kh). The shoaling chart accumulates local phase and scales amplitude by the square root of the offshore to local group speed ratio, assuming conservation of energy flux along parallel rays. Linear theory stops being reliable near breaking.

profile.js builds a cross-section from six connected cubic curves. A moving parameter controls the transition between an unbroken shoulder, a plunging lip and spent foam. The same curves drive the GPU mesh, spray emitters, camera and annotated section. The geometry is expressed in nominal wave heights. The 3D break has no fluid solver, surveyed seabed or prediction of a real break. ocean.js uses a procedural slope texture, animated surface displacement, directional scattering, sky reflections and a second camera at the sun. A depth map estimates how much water the sunlight has crossed to reach the face and spray. Light absorption is approximate. Opposite points of the falling sheet give a local estimate of its thickness. The barrel reflects a simplified opening to the sky.

The lip meets the water where the modelled tip crosses the receiving surface. Seven samples over the last tenth of a cycle drive a first splash, a delayed rebound and drifting patches of bubbles. Recomputing these samples from the playhead makes the effects repeatable when scrubbing and saving a film. The timing and strength are illustrative. The sequence draws on [laboratory measurements of plunging breakers](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/plunging-breakers-part-1-analysis-of-an-ensemble-of-wave-profiles/9DA630A5718361A3579618BB022B8F35).

surf-audio.js synthesises surf locally only after sound is enabled.

boards.js generates station-based hulls, rails, fins and stringers, then composites a studio shadow. travel.js overlays the illustrative storm and swell on the Blue Marble image. blue-marble.js contains the encoded JPEG, loaded only on opening Travel.

## Build

The repository includes the browser bundles. lab.js loads film-bundle.js only on the first save. sh build.sh uses the existing checkout’s esbuild, Three.js and Mediabunny. It never installs anything. For a fresh checkout with no dependencies, verify the working directory and the package name before installing.

```sh
test "$(node -p "require('./package.json').name")" = wave-lab && npm install --prefix "$PWD"
node --test tests.mjs
sh build.sh
```

Static hosting uses the committed bundle. Open index.html directly for a local check. No development server is needed.

## References and credits

- Robert H. Stewart, [Shoaling Waves and Coastal Processes](https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_%28Stewart%29/17%3A_Coastal_Processes_and_Tides/17.1%3A_Shoaling_Waves_and_Coastal_Processes).
- Stefan Jeschke, Hermann Birkholz and Heidrun Schumann, [A procedural model for interactive animation of breaking ocean waves](https://dspace.zcu.cz/items/4ca43331-3d76-49df-a43f-fe5f2a548b06). Background for the procedural approach.
- [NASA Earth Observatory, Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), August 2004 with topography and bathymetry. [Source JPEG](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/bmng/bmng-topography-bathymetry/august/world.topo.bathy.200408.3x5400x2700.jpg?w=3072&h=1536&fit=clip). The storm, clouds and rings are generated here.
- Inspired by [Cloud Lab](https://github.com/lovisdotio/cloud-lab). The ocean renderer and lesson content are independent.
- [Mediabunny 1.66.7 source](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz) handles encoding and packaging. The [MPL 2.0 licence](mediabunny-license.txt) is included.
- Foam wordmark, favicon and design conventions from Foam. Three.js and Inter Tight licences are included.
