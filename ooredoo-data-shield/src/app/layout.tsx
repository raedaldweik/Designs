import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import '@/styles/globals.css';
import '@/styles/ui.css';
import '@/styles/app.css';
import '@/styles/theme-light.css';
import { AppProvider } from '@/lib/app-context';

export const metadata: Metadata = {
  title: 'Ooredoo · Data Protection',
  description: 'Detect, classify and protect sensitive data before it is written anywhere else.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="light">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
