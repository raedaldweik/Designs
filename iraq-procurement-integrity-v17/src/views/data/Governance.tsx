import { Fragment, useState } from 'react';
import { Ban, Filter, KeyRound, ShieldCheck, UserRound } from 'lucide-react';
import { Tech } from '../../components/tech';
import { AUDIT, PARTIES, PARTIES_SQL, POLICY_TAGS, ROLES, ROW_POLICY_SQL, type RoleId } from '../../data/foundation';
import { tr } from '../../lib/i18n';
import { Code } from './code';

/** a dotted name that may break after its dots, not inside its words */
const brk = (s: string) =>
  s.split('.').map((p, i, all) => (
    <Fragment key={i}>
      {p}
      {i < all.length - 1 && (
        <>
          .<wbr />
        </>
      )}
    </Fragment>
  ));

/** What a role gets back from the same query: rows its ministry may see, personal columns masked by policy tag. */
function asRole(role: RoleId) {
  if (role === 'minister') return null;
  const rows = role === 'planning' ? PARTIES.filter((p) => p.ministry === 'moh') : PARTIES;
  const accounts = role === 'analyst' || role === 'auditor';
  return rows.map((p) => ({
    ...p,
    phone: `+964 7•• ••• ${p.phone}`,
    account: accounts ? `•••• ${p.account}` : null,
  }));
}

/** Who may see what, enforced in BigQuery, and this morning's log of who looked. */
export function Governance() {
  const [role, setRole] = useState<RoleId>('analyst');
  const cur = ROLES.find((r) => r.id === role)!;
  const rows = asRole(role);
  return (
    <div className="dt9-gov fit-grow">
      <section className="panel dt9-roles" aria-label={tr('Roles')}>
        <header className="dt9-ph">
          <h2>{tr('Roles')}</h2>
          <span className="sp" />
          <Tech name="IAM" state="proposed" />
        </header>
        <ul className="dt9-role-l fit-scroll">
          {ROLES.map((r) => (
            <li key={r.id}>
              <button className={`dt9-role ${r.id === role ? 'is-sel' : ''}`} aria-pressed={r.id === role} onClick={() => setRole(r.id)}>
                <span className="dt9-role-t">
                  <UserRound size={15} aria-hidden="true" />
                  <b>{r.name}</b>
                  {r.you && <em>{tr('You')}</em>}
                </span>
                <code className="dt9-mono dt9-role-p" dir="ltr">
                  {r.principal}
                </code>
                <span className="dt9-role-s">
                  <span>
                    <Filter size={12} aria-hidden="true" /> {r.rows}
                  </span>
                  <span>
                    <KeyRound size={12} aria-hidden="true" /> {r.personal}
                  </span>
                </span>
                {r.id === role && (
                  <span className="dt9-role-iam" dir="ltr">
                    {r.iam.map((x) => (
                      <code key={x}>{brk(x)}</code>
                    ))}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel dt9-seen" aria-label={tr('The same query, as this role sees it')}>
        <header className="dt9-ph">
          <h2>
            {tr('The same query, as this role sees it')}
            <span className="sub">{cur.name}</span>
          </h2>
          <span className="sp" />
          <Tech name="BigQuery" state="prepared" />
        </header>
        <div className="dt9-seen-in fit-scroll">
          <Code text={PARTIES_SQL} lang="sql" label={tr('Query')} />
          {rows ? (
            <>
              <table className="dt9-grid dt9-parties">
                <thead>
                  <tr>
                    <th>{tr('Tender')}</th>
                    <th>{tr('Ministry')}</th>
                    <th>{tr('Supplier')}</th>
                    <th>
                      {tr('Signatory')}
                      <small className="dt9-mono">personal.name</small>
                    </th>
                    <th>
                      {tr('Phone')}
                      <small className="dt9-mono">personal.phone</small>
                    </th>
                    <th>
                      {tr('Account')}
                      <small className="dt9-mono">financial.account</small>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.tender}>
                      <td className="dt9-mono">{p.tender}</td>
                      <td>{p.ministryName}</td>
                      <td>{p.supplier}</td>
                      <td className="dt9-masked">{p.signatory}</td>
                      <td className="dt9-masked num" dir="ltr">
                        {p.phone}
                      </td>
                      <td className="dt9-masked num" dir="ltr">
                        {p.account ?? <span className="dt9-null">NULL</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="dt9-seen-note">
                <ShieldCheck size={14} aria-hidden="true" />
                {role === 'planning'
                  ? tr('Row policy ministry_health returns the Ministry of Health’s 3 rows of 5. Names show as initials, phones as their last four digits; accounts are nullified for this role.')
                  : role === 'agents'
                    ? tr('All 5 rows. Names show as initials and phones as their last four digits; the agents get no bank accounts.')
                    : tr('All 5 rows. Names show as initials, phones and accounts as their last four digits. No role in this demo sees full names or numbers.')}
              </p>
            </>
          ) : (
            <div className="dt9-denied" role="status">
              <Ban size={18} aria-hidden="true" />
              <div>
                <b>{tr('Access denied')}</b>
                <p>{tr('This role reads aggregate views only: national and ministry totals, with no names, phones or accounts. The attempt is logged.')}</p>
              </div>
            </div>
          )}

          <div className="dt9-policies">
            <div className="dt9-pol">
              <h3>{tr('Row access by ministry')}</h3>
              <Code text={ROW_POLICY_SQL} lang="sql" label={tr('Row access by ministry')} />
            </div>
            <div className="dt9-pol">
              <h3>
                {tr('Policy tags')}
                <Tech name="Knowledge Catalog" state="proposed" compact />
              </h3>
              <ul className="dt9-tags">
                {POLICY_TAGS.map((t) => (
                  <li key={t.tag}>
                    <code className="dt9-tag dt9-mono">{t.tag}</code>
                    <span>{t.rule}</span>
                    <small className="dt9-mono" dir="ltr">
                      {t.cols}
                    </small>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="panel dt9-audit" aria-label={tr('Audit log, this morning')}>
        <header className="dt9-ph">
          <h2>
            {tr('Audit log')}
            <span className="sub">{tr('Today since 06:00')}</span>
          </h2>
          <span className="sp" />
          <Tech name="Cloud Audit Logs" state="prepared" />
        </header>
        <ol className="dt9-log fit-scroll" tabIndex={0} aria-label={tr('Audit log')}>
          {AUDIT.map((a, i) => (
            <li key={i} className={a.denied ? 'is-denied' : ''}>
              <span className="dt9-log-t num">{a.t}</span>
              <div>
                <b>
                  {a.who}
                  {a.whoNote && <em> · {a.whoNote}</em>}
                </b>
                <code className="dt9-mono" dir="ltr">
                  {a.method} · {brk(a.resource)}
                </code>
                <span>{a.note}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
