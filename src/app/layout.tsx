import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Fraunces } from 'next/font/google';
import { TopBar } from '@/components/app-shell/top-bar';
import { BrandProvider } from '@/components/app-shell/brand-context';
import { getAllBrands } from '@/lib/brands';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-fraunces',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PUSH Creative Director',
  description:
    'Workspace tool for PUSH Media — Instagram post development for Sambucol Canada and Promensil Canada.',
};

// Force dynamic rendering so getAllBrands() actually runs at request time
// rather than being baked into the deployed HTML at build time. Without
// this, Next.js was caching the empty brand list from the first build.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const brands = await getAllBrands();
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} ${fraunces.variable} dark`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <BrandProvider brands={brands}>
          <TopBar />
          <main className="mx-auto max-w-[1400px] px-6 py-12">{children}</main>
        </BrandProvider>
      </body>
    </html>
  );
}
