import type { Metadata } from 'next';
import Script from 'next/script';
import { Playfair_Display, Merriweather, Poppins } from 'next/font/google';
import './globals.css';
import PageLoader from './components/PageLoader';
import LenisProvider from './components/LenisProvider';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-playfair',
  display: 'swap',
});

const merriweather = Merriweather({
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  variable: '--font-merriweather',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Liberty India | India\'s Leading Destination Management Company | DMC & MICE',
  description:
    'Liberty India is India\'s premier Destination Management Company (DMC) specialising in MICE, Leisure travel, Events & Beyond. Experience where ancient wisdom meets modern luxury across India\'s most iconic destinations.',
  keywords: [
    'Liberty India',
    'India DMC',
    'Destination Management Company India',
    'MICE India',
    'India luxury travel',
    'India corporate events',
    'India incentive travel',
    'India conferences',
    'India exhibitions',
    'leisure travel India',
    'India tour operator',
    'luxury India tours',
    'India heritage tours',
    'India wildlife tours',
    'India wellness retreats',
    'India cultural tours',
  ],
  authors: [{ name: 'Liberty India' }],
  creator: 'Liberty India',
  publisher: 'Liberty India',
  metadataBase: new URL('https://liberty-india.com'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://liberty-india.com',
    siteName: 'Liberty India',
    title: 'Liberty India | India\'s Leading DMC & MICE Company',
    description:
      'India\'s premier Destination Management Company specialising in MICE, Leisure travel, Events & Beyond. Where ancient wisdom meets modern luxury.',
    images: [
      {
        url: '/images/home-section/mar.jpg',
        width: 1920,
        height: 1080,
        alt: 'Liberty India - Where Ancient Wisdom Meets Modern Luxury',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Liberty India | India\'s Leading DMC & MICE Company',
    description:
      'India\'s premier Destination Management Company specialising in MICE, Leisure travel, Events & Beyond.',
    images: ['/images/home-section/mar.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: '/favicon.ico',
  },
};

/** JSON-LD structured data for SEO */
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'TravelAgency',
  name: 'Liberty India',
  description:
    "India's Leading Destination Management Company specialising in MICE, Leisure, Events & Beyond.",
  url: 'https://liberty-india.com',
  image: 'https://liberty-india.com/images/home-section/mar.jpg',
  address: {
    '@type': 'PostalAddress',
    addressCountry: 'IN',
  },
  areaServed: {
    '@type': 'Country',
    name: 'India',
  },
  serviceType: [
    'Destination Management',
    'MICE',
    'Leisure Travel',
    'Corporate Events',
    'Incentive Travel',
  ],
  slogan: 'Where Ancient Wisdom Meets Modern Luxury',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${playfair.variable} ${merriweather.variable} ${poppins.variable}`}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${merriweather.className} antialiased overflow-x-hidden`}>
        {/* Google tag (gtag.js) */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-ZF4KF99T6G"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-ZF4KF99T6G');
          `}
        </Script>
        {/* Meta Pixel Code */}
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '2581942485659902');
            fbq('track', 'PageView');
          `}
        </Script>
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            alt=""
            src="https://www.facebook.com/tr?id=2581942485659902&ev=PageView&noscript=1"
          />
        </noscript>
        <PageLoader />
        <LenisProvider>{children}</LenisProvider>
      </body>
    </html>
  );
}
