export default function Mixer({
  volA,
  volB,
  xfader,
  onVolAChange,
  onVolBChange,
  onXfaderChange,
}) {
  return (
    <section className="mixer" aria-label="Liquid Mixer">
      <strong>LIQUID MIXER</strong>

      <div className="fader-group">
        <div className="fader-col">
          <input
            type="range"
            className="vertical"
            min="0"
            max="1"
            step="0.01"
            value={volA}
            onChange={(e) => onVolAChange(parseFloat(e.target.value))}
            aria-label="Channel A Volume"
          />
          <small>CH A</small>
          <span className="fader-val">{Math.round(volA * 100)}%</span>
        </div>

        <div className="fader-col">
          <input
            type="range"
            className="vertical"
            min="0"
            max="1"
            step="0.01"
            value={volB}
            onChange={(e) => onVolBChange(parseFloat(e.target.value))}
            aria-label="Channel B Volume"
          />
          <small>CH B</small>
          <span className="fader-val">{Math.round(volB * 100)}%</span>
        </div>
      </div>

      <div className="crossfader-box">
        <div className="xfader-labels">
          <small>A</small>
          <small
            className="xfader-center"
            title="Double-click to center crossfader"
            onDoubleClick={() => onXfaderChange(0.5)}
          >
            CROSSFADER
          </small>
          <small>B</small>
        </div>
        <input
          type="range"
          className="crossfader"
          min="0"
          max="1"
          step="0.01"
          value={xfader}
          onChange={(e) => onXfaderChange(parseFloat(e.target.value))}
          aria-label="Crossfader"
        />
      </div>
    </section>
  );
}