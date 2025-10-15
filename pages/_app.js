
import '../styles.css';
import Script from 'next/script';

export default function MyApp({ Component, pageProps }) {
  const env = {
    NEXT_PUBLIC_CONTACTS_CSV_URL: process.env.NEXT_PUBLIC_CONTACTS_CSV_URL || '',
    NEXT_PUBLIC_CURRICULUM_CSV_URL: process.env.NEXT_PUBLIC_CURRICULUM_CSV_URL || '',
    NEXT_PUBLIC_SHEET_REFRESH_MS: process.env.NEXT_PUBLIC_SHEET_REFRESH_MS || ''
  };
  const js = `window.__ENV__ = ${JSON.stringify(env)};`;
  return (
    <>
      <Script id="env" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: js }} />
      <Component {...pageProps} />
    </>
  );
}
