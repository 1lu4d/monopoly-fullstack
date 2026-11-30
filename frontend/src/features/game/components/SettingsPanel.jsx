import { useEffect, useState } from 'react';
import { PRESETS, SETTINGS_OPTIONS, SETTINGS_UI } from '@monopoly/shared';
import { text } from '../../../lib/i18n.js';

const formatValue = (format, value) => {
  if (format === 'money') return `$${value}`;
  if (format === 'seconds') return text('settings.seconds', { n: value });
  return String(value);
};

function RangeControl({ id, option, value, disabled, onCommit }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]); // the server's value wins

  function commit(raw) {
    const number = Math.min(option.max, Math.max(option.min, Math.round(Number(raw))));
    if (!Number.isFinite(number)) { setDraft(value); return; }
    setDraft(number);
    if (number !== value) onCommit(number);
  }

  const sliderValue = Number.isFinite(Number(draft)) && draft !== '' ? Number(draft) : value;
  return (
    <div className="range-control">
      <input
        type="range" id={id} min={option.min} max={option.max} step={option.step} value={sliderValue} disabled={disabled}
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={(event) => commit(event.currentTarget.value)}
        onKeyUp={(event) => commit(event.currentTarget.value)}
      />
      <input
        type="number" className="range-number" min={option.min} max={option.max} value={draft} disabled={disabled}
        aria-label={id}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') commit(event.currentTarget.value); }}
      />
    </div>
  );
}

function Toggle({ id, value, disabled, onChange }) {
  return (
    <button type="button" id={id} role="switch" aria-checked={value} disabled={disabled} className={`switch ${value ? 'is-on' : ''}`} onClick={() => onChange(!value)}>
      <span>{value ? text('settings.on') : text('settings.off')}</span><i />
    </button>
  );
}

function Choice({ settingKey, format, value, disabled, onChange }) {
  return (
    <div className="choice-group" role="radiogroup">
      {SETTINGS_OPTIONS[settingKey].map((option) => (
        <button
          type="button" role="radio" aria-checked={option === value} key={String(option)} disabled={disabled}
          className={option === value ? 'is-selected' : ''}
          onClick={() => option !== value && onChange(option)}
        >
          {text(`settings.settings.${settingKey}.options.${option}`) !== `settings.settings.${settingKey}.options.${option}`
            ? text(`settings.settings.${settingKey}.options.${option}`)
            : formatValue(format, option)}
        </button>
      ))}
    </div>
  );
}

// Room settings. `settings` = the values to show, `editable` = the host may change them,
// `onChange(patch)` sends a patch with one or several keys. Only keys present in `settings`
// are shown, so the same panel shows the room settings (waiting page) and the game rules.
export function SettingsPanel({ settings, editable, onChange, showPresets = true }) {
  const visible = SETTINGS_UI.filter(({ key, visibleWhen }) => (
    key in settings && Object.entries(visibleWhen ?? {}).every(([other, expected]) => (Array.isArray(expected) ? expected.includes(settings[other]) : settings[other] === expected))
  ));

  return (
    <div className="settings-panel">
      {showPresets && editable && (
        <div className="preset-row">
          <span>{text('settings.presets.title')}</span>
          {Object.entries(PRESETS).map(([name, preset]) => {
            const active = Object.entries(preset).every(([key, value]) => settings[key] === value);
            return (
              <button type="button" key={name} className={active ? 'is-selected' : ''} onClick={() => onChange({ ...preset })}>
                {text(`settings.presets.${name}`)}
              </button>
            );
          })}
        </div>
      )}
      {visible.map(({ key, control, format }) => {
        const id = `setting-${key}`;
        const value = settings[key];
        return (
          <div className="setting-row" key={key}>
            <div className="setting-head">
              <label htmlFor={id}>{text(`settings.settings.${key}.label`)}</label>
              <span className="setting-value">{control === 'toggle' ? (value ? text('settings.on') : text('settings.off')) : formatValue(format, value)}</span>
            </div>
            {control === 'range' && <RangeControl id={id} option={SETTINGS_OPTIONS[key]} value={value} disabled={!editable} onCommit={(next) => onChange({ [key]: next })} />}
            {control === 'toggle' && <Toggle id={id} value={value} disabled={!editable} onChange={(next) => onChange({ [key]: next })} />}
            {control === 'choice' && <Choice settingKey={key} format={format} value={value} disabled={!editable} onChange={(next) => onChange({ [key]: next })} />}
            <p className="setting-hint">{text(`settings.settings.${key}.hint`)}</p>
          </div>
        );
      })}
      {!editable && showPresets && <p className="setting-note">{text('settings.hostOnly')}</p>}
    </div>
  );
}
