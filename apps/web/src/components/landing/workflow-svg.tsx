"use client";

import { useEffect, useRef, useState } from "react";

const svgTextCache = new Map<string, Promise<string>>();

function fetchSvgOnce(src: string): Promise<string> {
  const cached = svgTextCache.get(src);
  if (cached) return cached;
  const req = fetch(src).then((res) => {
    if (!res.ok) {
      svgTextCache.delete(src);
      throw new Error(`Failed to load illustration (${res.status})`);
    }
    return res.text();
  });
  svgTextCache.set(src, req);
  return req;
}

function sanitizeSvg(svg: SVGSVGElement): void {
  svg.querySelectorAll("script, foreignObject").forEach((node) => node.remove());
  for (const el of [svg, ...Array.from(svg.querySelectorAll("*"))]) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if (
        (name === "href" || name === "xlink:href") &&
        attr.value.trim().toLowerCase().startsWith("javascript:")
      ) {
        el.removeAttribute(attr.name);
      }
    }
  }
}

interface WorkflowSvgProps {
  src: string;
  alt: string;
  className?: string;
}

export function WorkflowSvg({ src, alt, className }: WorkflowSvgProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchSvgOnce(src)
      .then((raw) => {
        if (!alive || !hostRef.current) return;
        const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
        const root = doc.documentElement;
        if (doc.querySelector("parsererror") || !root || root.tagName.toLowerCase() !== "svg") {
          return;
        }
        const svgEl = root as unknown as SVGSVGElement;
        sanitizeSvg(svgEl);
        svgEl.removeAttribute("width");
        svgEl.removeAttribute("height");
        svgEl.setAttribute("role", "img");
        svgEl.setAttribute("aria-label", alt);
        svgEl.setAttribute("preserveAspectRatio", "xMidYMid meet");
        svgEl.classList.add("wf-svg");
        const imported = document.importNode(svgEl, true);
        hostRef.current.replaceChildren(imported);
        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(false);
      });

    return () => {
      alive = false;
      if (hostRef.current) {
        hostRef.current.replaceChildren();
      }
    };
  }, [alt, src]);

  return (
    <div className={`wf-media${className ? ` ${className}` : ""}`}>
      {!ready ? (
        <img
          src={src}
          alt={alt}
          width={320}
          height={240}
          className="wf-svg-fallback"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <div ref={hostRef} className={`wf-svg-slot${ready ? " is-ready" : ""}`} />
    </div>
  );
}
