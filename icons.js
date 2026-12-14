import ArrowUp01 from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Cancel01 from "@hugeicons/core-free-icons/Cancel01Icon";
import Download01 from "@hugeicons/core-free-icons/Download01Icon";
import InformationCircle from "@hugeicons/core-free-icons/InformationCircleIcon";
import Layers01 from "@hugeicons/core-free-icons/Layers01Icon";
import Pause from "@hugeicons/core-free-icons/PauseIcon";
import Play from "@hugeicons/core-free-icons/PlayIcon";
import Refresh from "@hugeicons/core-free-icons/RefreshIcon";
import Replay from "@hugeicons/core-free-icons/ReplayIcon";
import Saturn from "@hugeicons/core-free-icons/SaturnIcon";
import SlidersHorizontal from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
import Tap from "@hugeicons/core-free-icons/Tap01Icon";
import Tsunami from "@hugeicons/core-free-icons/TsunamiIcon";

const controls = {
  orbit: Saturn,
  ride: Tsunami,
  slice: Layers01,
  info: InformationCircle,
  tap: Tap,
  settings: SlidersHorizontal,
  chevron: ArrowUp01,
  close: Cancel01,
  play: Play,
  pause: Pause,
  replay: Replay,
  reset: Refresh,
  download: Download01,
};

// Colour and weight follow the button.
export function icon(name) {
  const paths = controls[name].map(([tag, { d, cx, cy, r }]) =>
    tag === "circle" ? `<circle cx="${cx}" cy="${cy}" r="${r}"/>` : `<path d="${d}"/>`,
  ).join("");
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${paths}</svg>`;
}
