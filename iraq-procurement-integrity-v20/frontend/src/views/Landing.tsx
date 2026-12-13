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
          <span className="brand14">
            <span className="ar" lang="ar">
              جمهورية العراق
            </span>
            <span className="en" lang="en">
              Republic of Iraq
            </span>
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
          {L('Public Spending', 'نزاهة')} <br />
          <em>{L('Integrity', 'الإنفاق العام')}</em>
        </h1>
        <div className="l-alt" lang={L('ar', 'en')}>
          {L('نزاهة الإنفاق العام', 'Public Spending Integrity')}
        </div>
        <p className="l-sub ln9-sub">
          {L(
            'Every government contract is checked by AI before the money leaves. See which ones to stop, how much that protects, and whether the work was built.',
            'يُدقَّق كل عقد حكومي بالذكاء الاصطناعي قبل صرف المال: أي العقود يجب إيقافها، وكم يحمي ذلك من المال العام، وهل نُفِّذ العمل فعلاً.',
          )}{' '}
          {L('AI reads the records and the Arabic documents, and answers questions about any of it.', 'يقرأ الذكاء الاصطناعي السجلات والوثائق العربية، ويجيب عن أي سؤال فيها.')}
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
