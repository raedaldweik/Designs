'use client';

import Link from 'next/link';
import { ArrowRight, ScanSearch, ShieldCheck, Wand2 } from 'lucide-react';
import { Atmosphere } from '@/components/Atmosphere';
import { DataStreams } from '@/components/DataStreams';
import { StandaloneChrome } from '@/components/shell';
import { APP_NAME, LOGO } from '@/lib/brand';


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
