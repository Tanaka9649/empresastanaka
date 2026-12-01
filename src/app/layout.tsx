import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tanaka Metrics Control", template: "%s · Tanaka Metrics Control" },
  description: "Gestão centralizada das empresas, clientes, CRM e projetos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f17" },
  ],
};

// Aplica o tema salvo antes da pintura (evita "piscar" claro/escuro)
const themeScript = `(function(){try{var t=localStorage.getItem('tmc-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        style={{ ["--font-sans" as string]: '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' }}
        className="min-h-screen font-sans"
      >
        {children}
      </body>
    </html>
  );
}
