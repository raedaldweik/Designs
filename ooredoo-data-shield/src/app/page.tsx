'use client';

import Link from 'next/link';
import { ArrowRight, ScanSearch, Shield, ShieldCheck, Wand2 } from 'lucide-react';
import { Atmosphere } from '@/components/Atmosphere';
import { DataStreams } from '@/components/DataStreams';
import { StandaloneChrome } from '@/components/shell';

const LOGO = '/assets/ooredoo/hd/ooredoo-logo-concept-alpha.png';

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
            An on-prem agent reads your table, protects what is sensitive and writes a table you can use — with you in the loop.
          </p>
          <div className="cta">
            <Link href="/workspace" className="btn btn-primary btn-xl">
              Get Started <ArrowRight size={18} />
            </Link>
            <Link href="/connectors" className="btn btn-ghost btn-xl">
              Add a dataset
            </Link>
          </div>
        </main>

        <div className="landing-strip">
          <div className="feat">
            <span className="ico">
              <ScanSearch size={20} strokeWidth={1.7} />
            </span>
            <div>
              Finds what is sensitive
              <span>Detectors first, on-prem model optional</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <ShieldCheck size={20} strokeWidth={1.7} />
            </span>
            <div>
              You stay in the loop
              <span>Nothing is written without approval</span>
            </div>
          </div>
          <div className="feat">
            <span className="ico">
              <Wand2 size={20} strokeWidth={1.7} />
            </span>
            <div>
              Hash · Mask · Encrypt
              <span>See each one on your own data</span>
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
