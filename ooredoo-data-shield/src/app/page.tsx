'use client';

import Link from 'next/link';
import { ArrowRight, ScanSearch, ShieldCheck, Wand2 } from 'lucide-react';
import { Atmosphere } from '@/components/Atmosphere';
import { DataStreams } from '@/components/DataStreams';
import { StandaloneChrome, ThemeToggle } from '@/components/shell';
import { APP_NAME, LOGO } from '@/lib/brand';


/** Illustration for the light landing: one record before and after. Example values only. */
const DEMO = [
  { col: 'full_name', raw: 'Layla Haddad', out: '***** ******', m: 'MASK', label: 'Masked' },
  { col: 'mobile_number', raw: '+974 5550 1234', out: '+974 **** **34', m: 'MASK', label: 'Masked' },
  { col: 'email', raw: 'layla.haddad@example.com', out: 'enc:v1:k1:nKGaS52UFB6soGz…', m: 'ENCRYPT', label: 'Encrypted' },
  { col: 'subscriber_id', raw: 'SUB-00821', out: 'psn:v1:sub:444d5896ad66…', m: 'HASH', label: 'Hashed' },
] as const;

export default function Landing() {
  return (
    <StandaloneChrome>
      <Atmosphere intense />
      <div className="landing">
        <div className="landing-art" aria-hidden>
          <div className="shield" />
          <DataStreams />
        </div>

        <header className="landing-top">
          <Link href="/" className="brandmark" aria-label={`Ooredoo ${APP_NAME}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="logo" src={LOGO} alt="Ooredoo" />
            <span className="divider" aria-hidden />
            <span className="title">{APP_NAME}</span>
          </Link>
          <div className="right">
            <ThemeToggle />
          </div>
        </header>

        <main className="landing-main">
          <h1>
            Data
            <br />
            <span className="grad-brand">Protection</span>
          </h1>
          <p className="sub">Read a table or a document. Hash, mask or encrypt what is sensitive. Write a protected copy.</p>
          <div className="cta">
            <Link href="/workspace" className="btn btn-primary btn-xl">
              Open workspace <ArrowRight size={18} />
            </Link>
            <Link href="/documents" className="btn btn-ghost btn-xl">
              Documents
            </Link>
          </div>
        </main>

        <div className="landing-demo" aria-hidden>
          <div className="ld-side">
            <span className="ld-k">Original</span>
            {DEMO.map((r) => (
              <div key={r.col} className="ld-row">
                <span className="ld-col">{r.col}</span>
                <span className="ld-val">{r.raw}</span>
              </div>
            ))}
          </div>
          <div className="ld-mid">
            <span className="ld-icon" />
            <span className="ld-arrow" />
          </div>
          <div className="ld-side">
            <span className="ld-k">Protected</span>
            {DEMO.map((r) => (
              <div key={r.col} className="ld-row">
                <span className="ld-col">{r.col}</span>
                <span className={`ld-val ${r.m}`}>{r.out}</span>
                <span className={`ld-m ${r.m}`}>{r.label}</span>
              </div>
            ))}
          </div>
          <span className="ld-note">Example record</span>
        </div>

        <div className="landing-strip">
          <div className="feat">
            <span className="ico">
              <ScanSearch size={20} strokeWidth={1.7} />
            </span>
            <div>
              Detection
              <span>Patterns, checksums and a local model</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <ShieldCheck size={20} strokeWidth={1.7} />
            </span>
            <div>
              Approval
              <span>Every write is signed off</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <Wand2 size={20} strokeWidth={1.7} />
            </span>
            <div>
              Hash · Mask · Encrypt
              <span>Chosen per column</span>
            </div>
          </div>
        </div>
      </div>
    </StandaloneChrome>
  );
}
