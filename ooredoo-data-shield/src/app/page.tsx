'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ScanSearch, Shield, ShieldCheck, Wand2 } from 'lucide-react';
import { Atmosphere } from '@/components/Atmosphere';
import { DataStreams } from '@/components/DataStreams';
import { StandaloneChrome } from '@/components/shell';
import { useApp } from '@/lib/app-context';

const LOGO = '/assets/ooredoo/hd/ooredoo-logo-concept-alpha.png';

export default function Landing() {
  const router = useRouter();
  const { setGuide } = useApp();
  return (
    <StandaloneChrome>
      <Atmosphere intense />
      <div className="landing">
        <div className="landing-art" aria-hidden>
          <div className="shield" />
          <DataStreams />
        </div>

        <header className="landing-top">
          <Link href="/" className="brandmark" aria-label="Ooredoo Data Shield">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="logo" src={LOGO} alt="Ooredoo (concept wordmark)" />
            <span className="divider" aria-hidden />
            <span className="product">
              <Shield className="shield" size={28} strokeWidth={1.7} />
              <span className="title">Data Shield</span>
            </span>
          </Link>
          <div className="right">
            <span>Secure Data. Smarter AI.</span>
            <span className="demo-notice" style={{ display: 'inline-flex' }} role="note">
              <i className="dot" aria-hidden />
              DEMO · SYNTHETIC DATA · SIMULATED ON-PREM
            </span>
          </div>
        </header>

        <main className="landing-main">
          <h1>
            Your data,
            <br />
            <span className="grad-brand">protected.</span>
          </h1>
          <p className="sub">Intelligent data privacy and protection for a safer AI future.</p>
          <p className="body">
            Discover, classify and protect sensitive data before it reaches approved analytics — with a human decision at every
            step that matters.
          </p>
          <div className="cta">
            <Link href="/sources" className="btn btn-primary btn-xl">
              Get Started <ArrowRight size={18} />
            </Link>
            <button
              className="btn btn-ghost btn-xl"
              onClick={() => {
                setGuide(true);
                router.push('/home');
              }}
            >
              Explore demo
            </button>
          </div>
        </main>

        <div className="landing-strip">
          <div className="feat">
            <span className="ico">
              <ScanSearch size={20} strokeWidth={1.7} />
            </span>
            <div>
              AI-assisted discovery
              <span>Deterministic detectors first, model optional</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <ShieldCheck size={20} strokeWidth={1.7} />
            </span>
            <div>
              Policy control
              <span>Human approval before any transform</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <Wand2 size={20} strokeWidth={1.7} />
            </span>
            <div>
              Flexible transformations
              <span>Redact · keyed hash · AES-256-GCM</span>
            </div>
          </div>
        </div>
        <p className="landing-foot">
          Concept demonstration using synthetic data only. Not an official Ooredoo product — branding is concept artwork pending
          approval. The on-premises boundary is simulated; this demo makes no privacy, compliance or residency guarantee.
        </p>
      </div>
    </StandaloneChrome>
  );
}
