import type { Metadata } from "next";
import Header from "@/components/Header";
import { CREDIT, STUDY_REPO, TITLE } from "@/lib/research";
import "./style.css";
export const metadata: Metadata = {
  title: {
    default: "Energy Futures Research",
    template: "%s · Energy Futures Research",
  },
  description: TITLE,
};
const themeScript =
  "try{var s=localStorage.getItem('atlas-theme');document.documentElement.dataset.theme=s==='dark'||s==='light'?s:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'}catch(e){}";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header />
        {children}
        <footer>
          <div>
            <strong>Energy Futures Research</strong>
            <p>{CREDIT}</p>
          </div>
          <div>
            <a href={STUDY_REPO}>Thesis repository ↗</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
