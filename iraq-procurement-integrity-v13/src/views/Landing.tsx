import { ArrowRight } from 'lucide-react';
import { Emblem } from '../components/ministry';
import { Clock, LangButton } from '../components/ui';
import { L, tr } from '../lib/i18n';
import { useNav } from '../lib/route';

/**
 * The entrance: the landscape as the one picture, the platform's name, what it is for in two sentences, and two
 * ways in. Everything else is inside.
 */
export function Landing() {
  const { go } = useNav();
  return (
    <div className="landing ln9">
      <div className="ln9-shade" aria-hidden />
      <header className="l-top">
        <div className="brand">
          <Emblem size={46} />
          <span className="brand-name">
            <b>{tr('National Data & AI Platform')}</b>
            <small>{tr('Republic of Iraq')}</small>
          </span>
        </div>
        <span className="sp" />
        <div className="l-tools">
          <Clock />
          <i className="bar-sep" />
          <LangButton />
        </div>
      </header>

      <main className="l-hero ln9-hero">
        <h1 className="display">
          {tr('National Data')}{' '}
          <br />
          <em>{tr('& AI Platform')}</em>
        </h1>
        <div className="l-alt" lang={L('ar', 'en')}>
          {L('المنصة الوطنية للبيانات والذكاء الاصطناعي', 'National Data & AI Platform')}
        </div>
        <p className="l-sub ln9-sub">
          {tr('Follow the 2026 budget from allocation to payment: is it being spent, is the work being built, are contracts fairly priced, and who wins them.')}{' '}
          {tr('Gemini reads the records and the Arabic documents, and answers questions about any of it.')}
        </p>
        <div className="l-cta">
          <button className="btn primary lg" onClick={() => go('overview')}>
            {tr('Enter the platform')} <ArrowRight size={16} className="flip" />
          </button>
        </div>
      </main>

    </div>
  );
}
