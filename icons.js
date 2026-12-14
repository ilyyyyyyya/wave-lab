import ArrowUp01 from "@hugeicons/core-free-icons/ArrowUp01Icon";
import ArrowUpRight01 from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Cancel01 from "@hugeicons/core-free-icons/Cancel01Icon";
import ChatGpt from "@hugeicons/core-free-icons/ChatGptIcon";
import Download01 from "@hugeicons/core-free-icons/Download01Icon";
import Layers01 from "@hugeicons/core-free-icons/Layers01Icon";
import Pause from "@hugeicons/core-free-icons/PauseIcon";
import Play from "@hugeicons/core-free-icons/PlayIcon";
import Refresh from "@hugeicons/core-free-icons/RefreshIcon";
import Replay from "@hugeicons/core-free-icons/ReplayIcon";
import Saturn from "@hugeicons/core-free-icons/SaturnIcon";
import SearchVisual from "@hugeicons/core-free-icons/SearchVisualIcon";
import SlidersHorizontal from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
import Tsunami from "@hugeicons/core-free-icons/TsunamiIcon";
import Wind from "@hugeicons/core-free-icons/WindIcon";

const controls = {
  chat: ChatGpt,
  external: ArrowUpRight01,
  orbit: Saturn,
  ride: Tsunami,
  slice: Layers01,
  motion: Wind,
  inspect: SearchVisual,
  adjust: SlidersHorizontal,
  chevron: ArrowUp01,
  close: Cancel01,
  play: Play,
  pause: Pause,
  replay: Replay,
  reset: Refresh,
  download: Download01,
};

// These Stroke Rounded icons use paths only. Colour and weight follow the button.
export function icon(name) {
  const paths = controls[name].map(([, { d }]) => `<path d="${d}"/>`).join("");
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${paths}</svg>`;
}
