// Generates abstract, clearly-illustrative rug artwork used as temporary catalogue
// imagery until real product photography is uploaded through the admin panel.
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = "public/placeholders";
mkdirSync(OUT, { recursive: true });

const texture = (id, freq = 0.85, strength = 0.18) => `
<filter id="${id}" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="7" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${strength} 0" result="a"/>
  <feComposite in="a" in2="SourceGraphic" operator="in" result="t"/>
  <feBlend in="SourceGraphic" in2="t" mode="multiply"/>
</filter>`;

const svg = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${texture("wool")}${defs}</defs>${body}</svg>`;

const floor = (w, h, c = "#efe8dc") => `<rect width="${w}" height="${h}" fill="${c}"/><rect width="${w}" height="${h}" fill="${c}" filter="url(#wool)" opacity=".6"/>`;

const designs = {
  "abstract-terracotta": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#f1ebe1")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="6" fill="#efe3cf"/>
<path d="M150 520 C 380 420, 520 690, 760 600 S 1050 380, 1050 520 L1050 1350 L150 1350 Z" fill="#c9734f"/>
<path d="M150 880 C 350 820, 470 1010, 700 960 S 980 820, 1050 900 L1050 1350 L150 1350Z" fill="#e7c9a6"/>
<circle cx="760" cy="380" r="120" fill="#8a5a3c"/>
<path d="M300 1150 C 420 1060, 560 1240, 700 1150" stroke="#2b2724" stroke-width="22" fill="none" stroke-linecap="round"/></g>`),
  "geometric-arches": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#ece6dc")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="4" fill="#f5efe4"/>
<path d="M260 1350 V760 a190 190 0 0 1 380 0 V1350Z" fill="#a3ad8f"/>
<path d="M560 1350 V560 a190 190 0 0 1 380 0 V1350Z" fill="#c8a27e"/>
<rect x="150" y="150" width="900" height="210" fill="#3a3836"/>
<circle cx="370" cy="255" r="55" fill="#e7c9a6"/></g>`),
  "round-sage": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#e9e1d4")}
<g filter="url(#wool)"><circle cx="600" cy="750" r="460" fill="#f4efe6"/>
<circle cx="600" cy="750" r="460" fill="none" stroke="#a3ad8f" stroke-width="60"/>
<path d="M300 760 C 420 600, 560 900, 700 720 S 860 620, 900 760" stroke="#4f6b4a" stroke-width="40" fill="none" stroke-linecap="round"/>
<circle cx="720" cy="560" r="70" fill="#c8a27e"/></g>`),
  "runner-charcoal": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#efe9df")}
<g filter="url(#wool)"><rect x="380" y="80" width="440" height="1340" rx="4" fill="#3a3836"/>
${Array.from({ length: 9 }, (_, i) => `<rect x="380" y="${180 + i * 140}" width="440" height="18" fill="#d9c7a7"/>`).join("")}
<rect x="430" y="80" width="18" height="1340" fill="#8a5a3c"/><rect x="752" y="80" width="18" height="1340" fill="#8a5a3c"/></g>`),
  "irregular-ivory": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#e4dacb")}
<g filter="url(#wool)"><path d="M260 420 C 300 220, 640 160, 820 260 S 1080 520, 990 820 S 1000 1240, 700 1290 S 210 1260, 200 960 S 220 600, 260 420Z" fill="#f7f2e8"/>
<path d="M420 600 C 520 520, 700 560, 760 680 S 700 940, 560 900 S 360 700, 420 600Z" fill="#d9c7a7"/>
<path d="M300 1080 C 460 1000, 640 1120, 860 1040" stroke="#b8643e" stroke-width="28" fill="none" stroke-linecap="round"/></g>`),
  "solid-sand": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#ece5da")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="4" fill="#c9b28c"/>
<rect x="210" y="210" width="780" height="1080" fill="none" stroke="#b39a73" stroke-width="10"/></g>`),
  "floral-blush": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#efe8de")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="4" fill="#f3e6df"/>
${[[420, 520], [780, 700], [460, 1040], [820, 1150]]
  .map(([x, y]) => [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${x}" cy="${y - 70}" rx="45" ry="80" fill="#d8a3a0" transform="rotate(${a} ${x} ${y})"/>`).join("") + `<circle cx="${x}" cy="${y}" r="38" fill="#c89b3c"/>`)
  .join("")}
<path d="M420 600 C 500 760, 700 640, 780 780" stroke="#4f6b4a" stroke-width="14" fill="none"/></g>`),
  "abstract-navy": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#ece6dc")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="4" fill="#27364f"/>
<path d="M150 300 C 450 380, 600 200, 1050 340 L1050 560 C 760 460, 500 640, 150 520Z" fill="#5b7aa0"/>
<circle cx="380" cy="980" r="170" fill="#efe3cf"/>
<path d="M600 1220 C 720 1080, 880 1180, 1050 1060 L1050 1350 L600 1350Z" fill="#c89b3c"/></g>`),
  "kids-cloud": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#e9e1d4")}
<g filter="url(#wool)"><path d="M250 900 C 150 900, 150 700, 300 720 C 300 520, 560 500, 600 640 C 680 480, 960 520, 930 740 C 1080 760, 1060 960, 920 960 L 300 960 C 270 960, 250 930, 250 900Z" fill="#f7f2e8"/>
<circle cx="480" cy="800" r="22" fill="#2b2724"/><circle cx="720" cy="800" r="22" fill="#2b2724"/>
<path d="M540 860 Q 600 910 660 860" stroke="#d8a3a0" stroke-width="16" fill="none" stroke-linecap="round"/></g>`),
  "geometric-mustard": () =>
    svg(1200, 1500, `${floor(1200, 1500, "#efe8dc")}
<g filter="url(#wool)"><rect x="150" y="150" width="900" height="1200" rx="4" fill="#f4ecdd"/>
<polygon points="150,150 600,600 150,1050" fill="#c89b3c"/>
<polygon points="1050,450 600,900 1050,1350" fill="#3a3836"/>
<rect x="520" y="200" width="160" height="160" fill="#b8643e"/></g>`),
};

for (const [name, make] of Object.entries(designs)) writeFileSync(`${OUT}/${name}.svg`, make());

// Wide hero composition
writeFileSync(
  `${OUT}/hero.svg`,
  svg(2400, 1350, `<rect width="2400" height="1350" fill="#d9cdbb"/><rect width="2400" height="1350" fill="#d9cdbb" filter="url(#wool)"/>
<rect y="0" width="2400" height="620" fill="#ebe3d6"/>
<g filter="url(#wool)"><path d="M520 760 C 700 640, 1300 600, 1800 690 S 2150 980, 1900 1180 S 900 1300, 600 1200 S 340 880, 520 760Z" fill="#f4ece0"/>
<path d="M800 840 C 1000 760, 1250 900, 1420 830 S 1700 780, 1760 900 C 1600 1060, 1200 1100, 900 1040 S 700 900, 800 840Z" fill="#c9734f"/>
<path d="M1100 1000 C 1250 950, 1450 1060, 1650 980" stroke="#2b2724" stroke-width="20" fill="none" stroke-linecap="round"/>
<circle cx="1560" cy="760" r="70" fill="#8a5a3c"/></g>
<rect x="1880" y="240" width="300" height="380" fill="#cfc2ae"/><rect x="1910" y="270" width="240" height="320" fill="#e7dccb"/>`),
);
console.log("placeholders written");
