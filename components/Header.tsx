"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { tabs } from "@/lib/research";
export default function Header() {
  const path = usePathname();
  const [dark, setDark] = useState(false),
    [open, setOpen] = useState(false);
  useEffect(() => {
    const apply = () =>
      setDark(document.documentElement.dataset.theme === "dark");
    apply();
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => {
      if (!localStorage.getItem("atlas-theme")) {
        document.documentElement.dataset.theme = media.matches
          ? "dark"
          : "light";
        apply();
        window.dispatchEvent(new Event("atlas-theme"));
      }
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const toggle = () => {
    const t = dark ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    setDark(!dark);
    try {
      localStorage.setItem("atlas-theme", t);
    } catch {}
    window.dispatchEvent(new Event("atlas-theme"));
  };
  return (
    <header className="mast">
      <div className="mast-inner">
        <Link href="/" className="wordmark">
          <span className="mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          Energy Futures <b>Research</b>
        </Link>
        <nav aria-label="Project">
          <Link className={path === "/" ? "active" : ""} href="/">
            Overview
          </Link>
          <button aria-expanded={open} onClick={() => setOpen(!open)}>
            Analyses ▾
          </button>
        </nav>
        <button
          className="theme"
          onClick={toggle}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          title={dark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {dark ? "☀" : "☾"}
          <span>{dark ? "Light" : "Dark"}</span>
        </button>
      </div>
      {open && (
        <div className="nav-drop">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={"/analysis/" + t.id}
              onClick={() => setOpen(false)}
            >
              {t.name}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
