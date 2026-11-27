/**
 * Picks the globe: Google Maps 3D when a Maps key is configured, otherwise (or on any failure)
 * the bundled offline globe. A small control lets the presenter connect a key or switch at run time.
 */
import { useState } from 'react';
import { Check, ChevronDown, Globe2, WifiOff } from 'lucide-react';
import { GlobeView, type Layers } from './GlobeView';
import { GoogleGlobe } from './GoogleGlobe';
import { getGlobePref, getMapsKey, hasEnvKey, saveGlobePref, saveMapsKey, type GlobePref } from '../lib/gmaps';

export function CrisisGlobe(props: { selectedId: string | null; onSelect: (id: string | null) => void; layers: Layers; focus: boolean }) {
  const [key] = useState(getMapsKey);
  const [pref, setPref] = useState<GlobePref>(getGlobePref);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const google = !!key && pref === 'google' && !failed;

  const choose = (p: GlobePref) => {
    saveGlobePref(p);
    setFailed(null);
    setPref(p);
    setOpen(false);
  };
  const connect = () => {
    if (!draft.trim()) return;
    saveMapsKey(draft);
    saveGlobePref('google');
    window.location.reload(); // the Maps script can only be loaded once per page, with one key
  };

  return (
    <>
      {google ? (
        <GoogleGlobe apiKey={key} selectedId={props.selectedId} onSelect={props.onSelect} layers={props.layers} onFail={setFailed} />
      ) : (
        <GlobeView {...props} />
      )}

      <div className="globe-src">
        <button className="btn sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog">
          {google ? <Globe2 size={13} /> : <WifiOff size={13} />}
          {google ? 'Google Maps 3D' : 'Offline globe'}
          <ChevronDown size={12} />
        </button>
        {open && (
          <div className="panel globe-pop" role="dialog" aria-label="Globe source">
            <button className="globe-opt" onClick={() => choose('google')} disabled={!key}>
              <Globe2 size={15} />
              <span><b>Google Maps 3D</b><small>Photorealistic Earth · needs internet</small></span>
              {google && <Check size={14} />}
            </button>
            <button className="globe-opt" onClick={() => choose('offline')}>
              <WifiOff size={15} />
              <span><b>Offline globe</b><small>Bundled imagery · works anywhere</small></span>
              {!google && <Check size={14} />}
            </button>
            {failed && <p className="globe-note">{failed}. Showing the offline globe.</p>}
            {!hasEnvKey() && (
              <form className="globe-key" onSubmit={(e) => { e.preventDefault(); connect(); }}>
                <label htmlFor="gmaps-key">{key ? 'Replace Maps API key' : 'Connect a Maps JavaScript API key'}</label>
                <div>
                  <input id="gmaps-key" type="password" autoComplete="off" spellCheck={false} placeholder="AIza…" value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <button className="btn sm primary" type="submit" disabled={!draft.trim()}>Connect</button>
                </div>
                <small>Stored only in this browser.{key && <> <button type="button" className="linkish" onClick={() => { saveMapsKey(null); window.location.reload(); }}>Remove key</button></>}</small>
              </form>
            )}
          </div>
        )}
      </div>
    </>
  );
}
