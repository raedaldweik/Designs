import { redirect } from 'next/navigation';

/** The app opens on the Tables workspace. */
export default function Home() {
  redirect('/workspace');
}
