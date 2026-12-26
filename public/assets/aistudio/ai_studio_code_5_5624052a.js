import { useEffect, useRef, useState } from 'react';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function Deck({ deckId, volume, onNotify }) {
  const audioRef = useRef(null);
  const objectUrlRef = useRef(null);

  const [trackTitle, setTrackTitle] = useState(`DECK ${deckId} - Load Track`);
  const [hasTrack, setHasTrack] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Sync volume from Mixer & Crossfader
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // Sync playback rate (speed/pitch)
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = nextUrl;
      audio.load();
    }

    setTrackTitle(file.name);
    setHasTrack(true);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!hasTrack || !audio?.src) {
      onNotify(`Please load an audio file into Deck ${deckId} first.`);
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        onNotify(`Playback error on Deck ${deckId}: ${err.message}`);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleCueReset = () => {
    const audio = audioRef.current;
    if (!hasTrack || !audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleSeek = (e) => {
    const nextTime = Number(e.target.value);
    if (audioRef.current && hasTrack) {
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  return (
    <section className="deck" aria-label={`Deck ${deckId}`}>
      {/* Digital Display Screen */}
      <div className="screen">
        <span className="track-title" title={trackTitle}>
          {trackTitle}
        </span>
        <button
          type="button"
          className="bpm-readout"
          title="Click to reset speed to 100%"
          onClick={() => setPlaybackRate(1)}
        >
          {Math.round(playbackRate * 100)}%
        </button>
      </div>

      {/* Scrubbable Track Progress */}
      <div className="timeline-row">
        <span className="time-code">{formatTime(currentTime)}</span>
        <input
          type="range"
          className="timeline-slider"
          min={0}
          max={duration || 0}
          step="0.1"
          value={currentTime}
          disabled={!hasTrack || !duration}
          onChange={handleSeek}
          aria-label={`Deck ${deckId} track position`}
        />
        <span className="time-code">{formatTime(duration)}</span>
      </div>

      {/* Diamond Prismatic Jog Wheel */}
      <div className="jog-wrapper">
        <div
          className={`jog-platter ${isPlaying ? 'spinning' : ''}`}
          style={{ animationDuration: `${(3 / playbackRate).toFixed(2)}s` }}
        >
          <div className="jog-marker" />
          <span className="jog-label">DECK {deckId}</span>
        </div>
      </div>

      {/* Transport & File Loader */}
      <div className="controls-row">
        <button
          type="button"
          className="btn-cue"
          onClick={handleCueReset}
          disabled={!hasTrack}
          title="Return to start (00:00)"
        >
          CUE
        </button>

        <button
          type="button"
          className={`btn-circle ${isPlaying ? 'playing' : ''}`}
          onClick={handleTogglePlay}
        >
          {isPlaying ? 'PAUSE' : 'PLAY'}
        </button>

        <label className="file-label">
          Load Audio
          <input type="file" accept="audio/*" onChange={handleFileChange} />
        </label>
      </div>

      {/* Tempo / Speed Control */}
      <div className="controls-row">
        <small>Speed</small>
        <input
          type="range"
          min="0.85"
          max="1.15"
          step="0.01"
          value={playbackRate}
          onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
          aria-label={`Deck ${deckId} playback speed`}
        />
      </div>

      {/* Audio Element */}
      <audio
        ref={audioRef}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          el.volume = volume;
          el.playbackRate = playbackRate;
          setDuration(el.duration || 0);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />
    </section>
  );
}