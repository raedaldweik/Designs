import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import '@/styles/globals.css';
import '@/styles/ui.css';
import '@/styles/pages.css';
import '@/styles/views.css';
import { AppProvider } from '@/lib/app-context';

export const metadata: Metadata = {
  title: 'Ooredoo Data Shield — Intelligent Data Privacy & Protection',
  description:
    'Concept presales demonstration: discover, classify and protect sensitive data with human approval before approved analytics. Synthetic data only.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
