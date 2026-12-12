import { ArrowRight, Play } from 'lucide-react';
import { Emblem } from '../components/ministry';
import { Clock, LangButton } from '../components/ui';
import { TOUR } from '../data/tour';
import { L, tr } from '../lib/i18n';
import { useNav } from '../lib/route';

/**
 * The entrance: the landscape as the one picture, the platform's name, what it is for in two sentences, and two
 * ways in. Everything else is inside.
 */
export function Landing() {
  const { go, startTour } = useNav();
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
          <span className="sim-flag">{tr('Demonstration environment')}</span>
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
          {tr('Ministry records, Arabic documents and registries in one governed place.')}{' '}
          {tr('Officers read documents, check prices and suppliers, and ask questions in Arabic; agents prepare the work and a person decides.')}
        </p>
        <div className="l-cta">
          <button className="btn primary lg" onClick={() => startTour(0)}>
            <Play size={16} /> {tr('Start the guided tour')}
          </button>
          <button className="btn lg l-own" onClick={() => go('overview')}>
            {tr('Explore the platform')} <ArrowRight size={16} className="flip" />
          </button>
          <span className="l-cta-note">{tr('{n} stops · about 6 minutes', { n: TOUR.length })}</span>
        </div>
      </main>

      <footer className="l-foot">
        <span>{tr('Designed for Google Cloud: BigQuery, Gemini and the Agent Development Kit.')}</span>
        <span className="sp" />
        <span>{tr('All tenders, companies, people and figures shown are synthetic. Not an official system of the Republic of Iraq.')}</span>
      </footer>
    </div>
  );
}
