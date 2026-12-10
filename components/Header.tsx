"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { tabs } from "@/lib/research";
export default function Header() {
  const path = usePathname();
  const [dark, setDark] = useState(false),
    [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pointerType = useRef("");
  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target))
        setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menu.current?.contains(document.activeElement))
        trigger.current?.focus();
      setOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);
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
          <Link
            href="/how-to"
            className={path === "/how-to" ? "active" : ""}
            aria-current={path === "/how-to" ? "page" : undefined}
          >
            How to use
          </Link>
          <Link className={path === "/" ? "active" : ""} href="/">
            Overview
          </Link>
          <div
            ref={menu}
            style={{ position: "relative" }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") setOpen(false);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setOpen(false);
            }}
          >
            <button
              ref={trigger}
              aria-expanded={open}
              aria-controls={open ? "analyses-links" : undefined}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setOpen(true);
              }}
              onPointerDown={(event) => {
                pointerType.current = event.pointerType;
              }}
              onClick={(event) => {
                const mouseClick = event.detail > 0 && pointerType.current === "mouse";
                setOpen((current) => mouseClick || !current);
              }}
            >
              Analyses ▾
            </button>
            {open && (
              <div
                id="analyses-links"
                className="nav-drop"
                style={{
                  right: 0,
                  width: "max-content",
                  minWidth: 0,
                  maxWidth: "min(22rem, 68vw)",
                }}
              >
                {tabs.map((t) => (
                  <Link
                    key={t.id}
                    href={"/analysis/" + t.id}
                    style={{ padding: "9px 12px", font: "inherit" }}
                    onClick={() => setOpen(false)}
                  >
                    {t.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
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
    </header>
  );
}
