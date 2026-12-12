import { useState } from 'react';
import { Layers } from 'lucide-react';
import { ARCH, LAYER_LABEL, LAYERS, RESIDENCY } from '../data/architecture';
import { tr } from '../lib/i18n';
import { useNav, type Section } from '../lib/route';
import { Drawer } from './Drawer';

/**
 * "How it's built": a quiet button in each page's head that opens the services that could power the page.
 * The only place in the demo that names products. What the demo itself does is kept apart from what is
 * proposed, and nothing proposed is shown as running.
 */
export function BuiltWithButton() {
  // V11: no 'How it's built' button for the executive audience
  return null;
}

export function BuiltWithButtonFull() {
  const { route } = useNav();
  const [open, setOpen] = useState(false);
  const section = route.tab === 'home' ? null : (route.tab as Section);
  if (!section || !ARCH[section]) return null;
  return (
    <>
      <button className="bw-btn" onClick={() => setOpen(true)} aria-haspopup="dialog" title={tr('Services that could power this page')}>
        <Layers size={13} />
        {tr('How it’s built')}
      </button>
      {open && <BuiltWith section={section} onClose={() => setOpen(false)} />}
    </>
  );
}

function BuiltWith({ section, onClose }: { section: Section; onClose: () => void }) {
  const a = ARCH[section]!;
  const layers = LAYERS.filter((l) => a.layers[l]?.length);
  return (
    <Drawer
      className="bw"
      label={tr('How it’s built')}
      icon={
        <span className="spark-badge">
          <Layers size={15} />
        </span>
      }
      title={tr('How it’s built')}
      onClose={onClose}
    >
      <section className="bw-part" aria-labelledby="bw-demo">
        <h3 id="bw-demo">{tr('In this demo')}</h3>
        <ul className="bw-demo">
          <li>
            <span className="bw-state is-built">{tr('Implemented')}</span>
            <span>{tr('The interface, its interactions and charts, in Arabic and English, working offline.')}</span>
          </li>
          <li>
            <span className="bw-state is-sim">{tr('Simulated')}</span>
            <span>{a.demo}</span>
          </li>
        </ul>
      </section>

      <section className="bw-part" aria-labelledby="bw-cloud">
        <h3 id="bw-cloud">
          {tr('Proposed on Google Cloud')}
          <span className="bw-state is-proposed">{tr('Not connected')}</span>
        </h3>
        <ol className="bw-stack">
          {layers.map((l) => (
            <li key={l} className="bw-layer">
              <span className="bw-layer-name">{LAYER_LABEL[l]}</span>
              <ul>
                {a.layers[l]!.map((s) => (
                  <li key={s.name} className="bw-svc">
                    <b dir="auto">{s.name}</b>
                    <span>{s.job}</span>
                    {s.note && <em>{s.note}</em>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <p className="bw-note">{RESIDENCY}</p>
    </Drawer>
  );
}
