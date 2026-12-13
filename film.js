// Kept out of the initial page bundle. All encoding runs on this device.
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";

const fps = 24;
async function codecs(width, height, sound) {
  for (const [video, audio, ext] of [
    ["avc", "aac", "mp4"],
    ["vp9", "opus", "webm"],
    ["vp8", "opus", "webm"],
  ]) {
    if (
      !(await canEncodeVideo(video, {
        width,
        height,
        frameRate: fps,
        bitrate: 16_000_000,
      }))
    )
      continue;
    if (
      sound &&
      !(await canEncodeAudio(audio, {
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 160000,
      }))
    )
      continue;
    return { video, audio, ext };
  }
}

export async function encode({
  canvas,
  portrait,
  seconds,
  soundtrack,
  frame,
  progress,
  signal,
}) {
  const [width, height] = portrait ? [1080, 1920] : [1920, 1080];
  const selected = await codecs(width, height, !!soundtrack);
  signal.throwIfAborted();
  if (!selected) return null;
  const { video, audio, ext } = selected;
  const output = new Output({
    format:
      ext === "mp4"
        ? new Mp4OutputFormat({ fastStart: "in-memory" })
        : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const picture = new CanvasSource(canvas, {
    codec: video,
    bitrate: 16_000_000,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(picture, { frameRate: fps });
  const sound = soundtrack
    ? new AudioBufferSource({ codec: audio, bitrate: 160000 })
    : null;
  if (sound) output.addAudioTrack(sound);
  try {
    await output.start();
    if (sound) {
      const buffer = await soundtrack();
      signal.throwIfAborted();
      await sound.add(buffer);
      sound.close();
    }
    // Read immediately after drawing. The WebGL backing store is cleared
    // after presentation, and a slower GPU must never skip movie frames.
    const count = seconds * fps;
    for (let i = 0; i < count; i++) {
      await new Promise(requestAnimationFrame);
      signal.throwIfAborted();
      const time = i / fps;
      frame(time, width, height);
      await picture.add(time, 1 / fps, { keyFrame: time === 9 || time === 16 });
      progress(Math.floor((100 * (i + 1)) / count));
    }
    signal.throwIfAborted();
    await output.finalize();
    return {
      blob: new Blob([output.target.buffer], { type: "video/" + ext }),
      ext,
    };
  } finally {
    if (output.state === "started") await output.cancel();
  }
}
