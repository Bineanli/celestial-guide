// Background music: "Falling Snow - Ambient Bells" by Dream-Protocol (Pixabay Content License), served locally.
// Playback only ever starts from a click on the toggle; it fades in on start and fades out before pausing.
const bgm = document.getElementById('bgm');
const toggle = document.getElementById('music-toggle');
const TARGET_VOLUME = 0.2;
const FADE_IN_S = 1.5;
const FADE_OUT_S = 1.2;

let fadeFrame = 0;
let playing = false;

const fadeTo = (target, seconds, onDone) => {
  cancelAnimationFrame(fadeFrame);
  const from = bgm.volume;
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / (seconds * 1000));
    bgm.volume = from + (target - from) * k;
    if (k < 1) {
      fadeFrame = requestAnimationFrame(step);
      return;
    }
    onDone();
  };
  fadeFrame = requestAnimationFrame(step);
};

const showState = () => {
  toggle.classList.toggle('playing', playing);
  toggle.setAttribute('aria-pressed', String(playing));
};

toggle.addEventListener('click', () => {
  playing = !playing;
  showState();
  if (!playing) {
    fadeTo(0, FADE_OUT_S, () => bgm.pause());
    return;
  }
  if (bgm.paused) bgm.volume = 0;
  bgm.play().catch((error) => {
    playing = false;
    showState();
    throw error;
  });
  fadeTo(TARGET_VOLUME, FADE_IN_S, () => {});
});

showState();
