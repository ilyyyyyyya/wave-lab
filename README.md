# Wave Lab

Open index.html directly in a WebGL 2 browser. No server or runtime downloads. Inspired by [Cloud Lab](https://github.com/lovisdotio/cloud-lab).

Drag to orbit, scroll or pinch to zoom. Sun moves the light. Ride places the camera inside the curl with drag to look around. Film loops a 24-second camera sequence. Use Space to pause, H to hide controls and Escape to return. Inspect cuts along the crest and can display surface normals.

## Renderer

Run sh build.sh after editing main.js or ocean.js. The checked-in lab.js includes Three.js under the MIT licence. In a bundled project import ocean from ocean.js as a named export. Calling ocean(canvas) returns a draw function taking state, camera position, target, pixel width and pixel height. See draw in main.js for the state and units.

The mesh follows the break in a moving frame. The vertex shader bends a strip around an arc and returns the outer lip down the back. The arc varies along the crest and in time. The fragment shader perturbs normals from a seeded noise texture, approximates transmission from relative height and blends reflected sky using a Fresnel term. Particles follow the crest and fall away under a quadratic acceleration. Each preset varies the same underlying geometry or lighting.

Height is a nominal scale in metres. This is a visual model, without fluid dynamics, bathymetry or forecast data. The section exposes the surface mesh. Spray and foam do not simulate collisions.
