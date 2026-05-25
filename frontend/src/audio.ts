type Tone = {
  frequency: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  volume?: number;
};

export type AudioController = {
  playSystem: () => void;
  playCorrect: () => void;
  playWrong: () => void;
  setMusicEnabled: (enabled: boolean) => void;
  stop: () => void;
};

export function createAudioController(): AudioController {
  let audioContext: AudioContext | null = null;
  let musicInterval = 0;
  let musicStep = 0;

  function getContext() {
    if (audioContext === null) {
      audioContext = new AudioContext();
    }

    if (audioContext.state === "suspended") {
      void audioContext.resume();
    }

    return audioContext;
  }

  function playTone({ frequency, duration, delay = 0, type = "sine", volume = 0.08 }: Tone) {
    const context = getContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startTime = context.currentTime + delay;
    const endTime = startTime + duration;

    oscillator.frequency.value = frequency;
    oscillator.type = type;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(endTime + 0.02);
  }

  function playSequence(tones: Tone[]) {
    tones.forEach(playTone);
  }

  function stopMusic() {
    if (musicInterval !== 0) {
      window.clearInterval(musicInterval);
      musicInterval = 0;
    }
  }

  function playMusicStep() {
    const pattern = [196, 247, 294, 330, 294, 247];
    playTone({
      frequency: pattern[musicStep % pattern.length],
      duration: 0.16,
      type: "triangle",
      volume: 0.025,
    });
    musicStep += 1;
  }

  return {
    playSystem() {
      playTone({ frequency: 440, duration: 0.055, type: "triangle", volume: 0.045 });
    },
    playCorrect() {
      playSequence([
        { frequency: 523, duration: 0.09, type: "triangle", volume: 0.07 },
        { frequency: 659, duration: 0.11, delay: 0.08, type: "triangle", volume: 0.075 },
        { frequency: 784, duration: 0.14, delay: 0.17, type: "triangle", volume: 0.08 },
      ]);
    },
    playWrong() {
      playSequence([
        { frequency: 180, duration: 0.14, type: "sawtooth", volume: 0.045 },
        { frequency: 130, duration: 0.18, delay: 0.1, type: "sawtooth", volume: 0.04 },
      ]);
    },
    setMusicEnabled(enabled: boolean) {
      stopMusic();
      if (!enabled) {
        return;
      }

      playMusicStep();
      musicInterval = window.setInterval(playMusicStep, 420);
    },
    stop() {
      stopMusic();
      if (audioContext !== null) {
        void audioContext.close();
        audioContext = null;
      }
    },
  };
}
