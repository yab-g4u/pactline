"use client";

import { useEffect, useRef, useState } from "react";

const SVG_URL = "/supply-chain-hero-hq.svg";
const POSTER_URL = "/supply-chain-hero-poster.webp";
const SCENE_ALT =
  "Animated isometric medicine supply chain illustrating procurement, manufacturing, port logistics, and warehouse delivery";

function sanitizeInlineSvg(svg: SVGSVGElement): void {
  // Strip any active scripting elements or inline event attributes defensively.
  svg.querySelectorAll("script, foreignObject").forEach((node) => node.remove());
  const all = [svg, ...Array.from(svg.querySelectorAll("*"))];
  for (const el of all) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if ((name === "href" || name === "xlink:href") && attr.value.trim().toLowerCase().startsWith("javascript:")) {
        el.removeAttribute(attr.name);
      }
    }
  }
}

export function SupplyChainHero() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [svgReady, setSvgReady] = useState(false);

  useEffect(() => {
    const mobileMq = window.matchMedia("(max-width: 899px)");
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    let activeController: AbortController | null = null;
    let mounted = true;

    const clearInlineSvg = () => {
      if (hostRef.current) {
        hostRef.current.replaceChildren();
      }
      if (mounted) {
        setSvgReady(false);
      }
    };

    const syncScene = () => {
      if (mobileMq.matches || reducedMq.matches) {
        activeController?.abort();
        activeController = null;
        clearInlineSvg();
        return;
      }

      if (hostRef.current && hostRef.current.childElementCount > 0) {
        return;
      }

      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      fetch(SVG_URL, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) {
            throw new Error(`Failed to fetch hero scene (${res.status})`);
          }
          return res.text();
        })
        .then((raw) => {
          if (!mounted || controller.signal.aborted || mobileMq.matches || reducedMq.matches) {
            return;
          }

          const parser = new DOMParser();
          const doc = parser.parseFromString(raw, "image/svg+xml");
          const parserError = doc.querySelector("parsererror");
          const root = doc.documentElement;
          if (parserError || !root || root.tagName.toLowerCase() !== "svg") {
            return;
          }

          const svgEl = root as unknown as SVGSVGElement;
          sanitizeInlineSvg(svgEl);

          svgEl.removeAttribute("width");
          svgEl.removeAttribute("height");
          svgEl.setAttribute("preserveAspectRatio", "xMidYMid meet");
          svgEl.setAttribute("role", "img");
          svgEl.setAttribute("aria-label", SCENE_ALT);
          svgEl.classList.add("hero-scene-svg");
          svgEl.style.setProperty("--bg", "transparent");
          svgEl.style.setProperty("--accent", "var(--ac)");
          svgEl.style.mixBlendMode = "multiply";

          const imported = document.importNode(svgEl, true);
          if (!hostRef.current || !mounted || controller.signal.aborted) {
            return;
          }
          hostRef.current.replaceChildren(imported);
          setSvgReady(true);
        })
        .catch(() => {
          // Keep the crisp still first frame visible if aborted or unavailable.
          if (mounted && !controller.signal.aborted) {
            setSvgReady(false);
          }
        });
    };

    syncScene();
    mobileMq.addEventListener("change", syncScene);
    reducedMq.addEventListener("change", syncScene);

    return () => {
      mounted = false;
      activeController?.abort();
      mobileMq.removeEventListener("change", syncScene);
      reducedMq.removeEventListener("change", syncScene);
      if (hostRef.current) {
        hostRef.current.replaceChildren();
      }
    };
  }, []);

  return (
    <div className="hero-scene-bleed">
      <div className="hero-scene-aspect">
        {!svgReady ? (
          <img
            className="hero-scene-poster"
            src={POSTER_URL}
            width={1280}
            height={720}
            alt={SCENE_ALT}
            decoding="sync"
            fetchPriority="high"
            referrerPolicy="no-referrer"
          />
        ) : null}
        <div
          ref={hostRef}
          className={`hero-scene-svg-slot${svgReady ? " is-ready" : ""}`}
        />
      </div>
    </div>
  );
}
