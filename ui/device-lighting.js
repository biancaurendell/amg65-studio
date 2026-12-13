import { appIcon } from "./aemeath-icons.js";
import {keyboardLooks, syncKeyboardLook, keyMaterial, keyArtwork} from "./keyboard-material.js";
// Studio / device desk and lighting. Previews stay local until a committed edit.
const css = `
.dl { display:grid; gap:17px; min-width:0; container-type:inline-size; }
.dl * { box-sizing:border-box; }
.dl .dl-head,.dl .dl-foot { display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between; }
.dl h2,.dl h3,.dl p { margin:0; }
.dl h2 {font-size:20px;letter-spacing:-.45px}
.dl h3 {font-size:15px;}
.dl small,.dl .sub {color:var(--muted);font-size:12px;line-height:1.65;}
.dl button {font:inherit;cursor:pointer;}
.dl button:disabled {cursor:not-allowed;opacity:.5;}
.dl button:focus-visible {outline:2px solid var(--accent);outline-offset:2px;}
.dl .dl-box {padding:18px;border:1px solid var(--line);border-radius:18px;min-width:0;background:var(--panel);}
.dl .dl-tag {font:600 10px/1.4 ui-monospace,Consolas,monospace;letter-spacing:1.6px;color:#91afbd;}
.dl .dl-info {display:flex;align-items:center;gap:9px;flex-wrap:wrap;}
.dl .dl-badge {background:#6be2de12;color:#7de3d8;border:1px solid #7de3d833;border-radius:30px;padding:5px 10px;display:inline-flex;align-items:center;gap:7px;font-size:12px;}
.dl .dl-badge:before {content:"";width:6px;height:6px;border-radius:50%;background:currentColor;}
.dl .warn {color:#ffbe8a;border-color:#ffbe8a44;background:#ffbe8a0a;}
.dl .dl-mat {position:relative;container-type:inline-size;width:min(100%,920px);margin:18px auto 23px;user-select:none;}
.dl .dl-housing {padding:1.5cqw 1.65cqw 1.7cqw;border-radius:2cqw;background:linear-gradient(155deg,#4b525e 0%,#303744 32%,#242b36 72%,#38404e);box-shadow:0 .5cqw 0 #1a2029,0 .71cqw 0 #090d15,0 1.3cqw 1.8cqw #0008,inset 0 1px 1px #a3acb888,inset 0 -1px 1px #0c1118;border:1px solid #59606c;}
.dl .dl-strip {display:flex;gap:1.5cqw;align-items:center;justify-content:flex-end;margin:0 .4cqw 1.2cqw;}
.dl .dl-matrix {display:block;width:calc(100% - 21cqw);height:5.3cqw;background:#080d14;border-radius:.8cqw;box-shadow:0 1px #667283,inset 0 0 0 2px #05070b;padding:.35cqw;}
.dl .dl-lcd {display:grid;place-content:center;width:11.5cqw;aspect-ratio:16/9;border:.45cqw solid #101620;border-radius:.8cqw;background:radial-gradient(ellipse at bottom right,#e3a7ff66,transparent 70%),linear-gradient(140deg,#1e4353,#16334d 55%,#191f32);text-align:center;color:#ddfaff;text-shadow:0 0 .7cqw #94e3fe77;font:600 2.7cqw/1.05 Consolas,monospace;box-shadow:0 1px #7b879b;}
.dl .dl-lcd span {font-size:.94cqw;letter-spacing:.13cqw;color:#b7d5e9;}
.dl .dl-keys {position:relative;touch-action:pan-y;background:#0d1118;border-radius:1cqw;box-shadow:0 0 0 .25cqw #141b2688;}
.dl .dl-keys.paint {touch-action:none;cursor:crosshair;}
.dl .dl-key {position:absolute;display:grid;place-content:center;padding:0;border:none;border-radius:.7cqw;background:linear-gradient(165deg,#3e4754 2%,#27303d 85%);font:600 1.48cqw/1 ui-sans-serif,"Segoe UI",sans-serif;letter-spacing:-.02em;color:#e6eef9;isolation:isolate;box-shadow:inset 0 1px #b7c5de55,inset 0 -.4cqw #1b232d,0 .14cqw .2cqw #000c;overflow:hidden;cursor:inherit;}
.dl .dl-key:before {content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(to top,var(--tint),transparent 85%);opacity:.36;}
.dl .dl-key:after {content:"";position:absolute;left:7%;right:7%;height:.21cqw;bottom:.24cqw;border-radius:10px;background:var(--tint);box-shadow:0 0 .6cqw var(--tint);}
.dl .dl-key.wide {font-size:1.19cqw;}
.dl .dl-key[data-led="0"] {background:linear-gradient(#4c626f,#324755);}
.dl button.dl-key:hover {outline:1px solid #f9fafb;z-index:1;filter:brightness(1.3);}
.dl .dl-device,.dl .dl-option {border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:10px;text-align:left;min-width:0;line-height:1.4;padding:9px 10px;font-size:13px;overflow-wrap:anywhere;}
.dl button:is(.dl-option,.dl-device):hover {border-color:#7498ad;}
.dl [aria-pressed=true]:is(.dl-option,.dl-device) {border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--bg));color:var(--accent);}
.dl .dl-tools {display:grid;gap:15px;}
.dl .dl-slider {display:grid;gap:6px;}
.dl .dl-slider input {width:100%;accent-color:var(--accent);margin:0;cursor:pointer;}
.dl output {color:var(--accent);font:600 13px/1.6 Consolas,monospace;}
.dl .dl-hue {display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.dl input[type=color] {border:1px solid var(--line);background:transparent;cursor:pointer;width:42px;height:34px;padding:1px;border-radius:8px;}
.dl input[type=text],.dl select {padding:8px;border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:8px;max-width:100%;}
.dl .dl-hue input[type=text] {width:95px;font:14px/1.2 Consolas,monospace;text-transform:uppercase;}
.dl .dl-dot {padding:0;border-radius:50%;width:23px;height:23px;background:var(--sample);border:1px solid #ffffff38;}
.dl .dl-dot[aria-pressed=true] {outline:2px solid var(--text);outline-offset:2px;}
.dl .dl-option {text-align:center;font-size:12px;padding:7px 10px;}
.dl .dl-device {display:flex;justify-content:space-between;align-items:center;flex:1;gap:12px;min-width:min(100%,240px);padding:14px;}
.dl .dl-spec {display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:14px;align-items:start;}
.dl .dl-spec strong {display:block;margin-top:4px;overflow-wrap:anywhere;font-size:15px;}
.dl .dl-sep {margin:14px 0;border:0;border-top:1px solid var(--line);}
.dl .dl-foot {min-height:32px;}
.dl .dl-error {overflow-wrap:anywhere;color:#ffb488;font-size:13px;}
.dl .dl-slot {display:grid;gap:12px;min-width:0;}
.dl .dl-stat {display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);}
.dl .dl-actions {display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.dl .dl-actions .btn {font-size:13px;}
.dl fieldset {margin:0;padding:0;border:none;min-width:0;}
.dl [hidden] {display:none!important;}
/* AMG65 top view: manual footprint, vendor photo for bezel and key-well offsets.
   The outer LCD lens is taller than the 240 × 135 active display inside it. */
.dl .dl-65 .dl-housing {
  position:relative;aspect-ratio:325.18/143.38;padding:0;border:0;background:transparent;
  box-shadow:none;isolation:isolate;
}
.dl .dl-65 .dl-housing::before {
  content:"";position:absolute;inset:7.9% 0 0;border-radius:2.1cqw;z-index:-1;
  background:linear-gradient(165deg,#ffffff0d,#0001),var(--case);
  border:.32cqw solid var(--edge);
  box-shadow:inset 0 .22cqw 0 #ffffff15,inset 0 -.28cqw #11131c7a,0 .32cqw 0 #21222b;
}
.dl .dl-65 .dl-strip {
  position:absolute;top:0;left:4.5%;height:21.55%;width:91%;margin:0;
  display:grid;grid-template-columns:minmax(0,1fr) 9.45cqw;grid-template-rows:minmax(0,1fr);align-items:stretch;
  gap:.86cqw;padding:.74cqw;border:.19cqw solid var(--edge);
  background:var(--rail);border-radius:1.4cqw;
  box-shadow:inset 0 .15cqw 0 #ffffff32,0 .27cqw 0 #161824;
}
.dl .dl-65 .dl-matrix {
  display:block;width:100%;min-width:0;min-height:0;height:100%;padding:.8cqw 1.55cqw;
  background:#101319;border-radius:1cqw;box-shadow:inset 0 .25cqw #050509,0 .12cqw #b8a8af;
}
.dl .dl-65 .dl-lcd {
  display:grid;place-items:center;width:100%;height:100%;aspect-ratio:auto;min-width:0;min-height:0;
  background:#11141b;border:.26cqw solid #22232a;border-radius:.96cqw;
  box-shadow:inset 0 0 0 1px #14131a,0 .1cqw #9c919a;
}
.dl .dl-65 .dl-lcd-face {
  display:grid;place-content:center;aspect-ratio:240/135;width:96%;
  background:#192c39;color:#def5ff;text-align:center;
  font:600 2.03cqw/1.1 Consolas,monospace;text-shadow:none;
}
.dl .dl-65 .dl-lcd-face span {font-size:.81cqw;letter-spacing:.06cqw;color:#c1b8cb;}
.dl .dl-mode-switch {
  position:absolute;top:12.9%;right:2.18%;width:1.93cqw;height:3.79cqw;
  background:#191821;border:.13cqw solid #14151b;border-radius:.66cqw;
  box-shadow:0 .1cqw #8e8994;display:grid;align-items:center;justify-items:center;
}
.dl .dl-mode-switch[data-position="dongle"] {align-items:end;}
.dl .dl-mode-switch:before {
  content:"";width:85%;height:57%;border-radius:.36cqw;
  background:linear-gradient(90deg,#b4b5c2,#e6e6ed 53%,#a4a5b4);border-top:.16cqw solid #f3f5fa;
  box-shadow:0 .16cqw .2cqw #05070b99;
}
.dl .dl-mode-switch:after {
  content:"";position:absolute;right:-.68cqw;top:.22cqw;width:.4cqw;height:.17cqw;
  background:var(--edge);box-shadow:0 1.44cqw var(--edge),0 2.88cqw var(--edge);
}
.dl .dl-65 .dl-keys {
  position:absolute;top:24.65%;left:2.8%;width:94.4%;background:var(--plate);border-radius:.83cqw;
  box-shadow:0 0 0 .68cqw #14161c,0 0 0 .9cqw var(--edge);
}
.dl .dl-65 .dl-key:after {height:.26cqw;box-shadow:none;}


.dl { --surface:#202124; --canvas:#000; --action:var(--accent,#00b9f3); --edge2:#3a3c40; --secondary:#b2b5bb;display:block; }
.dl :is(.dl-text,.dl-icon,.dl-open-matrix,.dl-tab) {background:transparent;border:none;color:var(--secondary);display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:7px;min-width:0;font-size:13px;border-radius:3px;}
.dl :is(.dl-text,.dl-icon,.dl-open-matrix,.dl-tab):enabled:hover {background:#ffffff09;color:#fff;}
.dl .dl-icon[aria-pressed=true] {color:#fff;background:#ffffff10;}
.dl .dl-homebar,.dl .dl-homefoot,.dl .dl-hero,.dl .dl-more {width:min(100%,1030px,max(560px,154vh - 310px - 1.54 * var(--footer-height,0px)));margin-inline:auto;}
.dl.dl-home {background:#000;min-height:calc(100dvh - var(--bar-height,68px) - var(--footer-height,0px));display:flex;flex-direction:column;padding:clamp(12px,3.4vh,38px) clamp(16px,5vw,90px);gap:10px;justify-content:center;}
.dl .dl-homebar,.dl .dl-homefoot {display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;}
.dl .dl-homefoot {color:#8e9398;font-size:12px;justify-content:flex-end;}
.dl .dl-homefoot>span {margin-right:auto;}
.dl .dl-homefoot .dl-text {font-size:12px;}
.dl .dl-hero {background:var(--surface);padding:clamp(17px,2vw,32px);border-radius:7px;display:grid;align-items:center;grid-template-columns:100%;gap:clamp(16px,2.5vh,28px);}
.dl .dl-model {display:flex;flex-direction:column;align-items:center;gap:5px;}
.dl .dl-model h2 {font-size:clamp(19px,1.85vw,27px);font-weight:700;letter-spacing:-.3px;line-height:1.15;}
.dl .dl-badge {background:none;border:none;color:#bfc2c5;padding:0;font:500 12px/1.4 var(--font);}
.dl .dl-badge:before {background:#6bce9a;}
.dl .dl-badge.warn:before {background:#e9a963;}
.dl .dl-homeactions {display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap;}
.dl .dl-homeactions .primary,.dl [data-apply].primary {padding:11px 24px;background:var(--action);color:#04141b;border:0;border-radius:3px;font-size:14px;font-weight:700;}
.dl button.dl-open-matrix {font-size:14px;color:#e0e2e6;padding:9px 12px;white-space:nowrap;}
.dl .dl-open-matrix span {font-size:11px;color:#a9b0b8;}
.dl .dl-open-matrix svg {color:#cae8ef;}
.dl .dl-open-matrix:hover svg {color:var(--action);}
.dl .dl-hero .dl-mat {width:98%;margin:0 auto;cursor:pointer;}
.dl .dl-hero .dl-mat:hover .dl-housing {filter:brightness(1.08);}
.dl .dl-hero .sub,.dl .dl-empty {text-align:center;}
.dl p:empty {display:none;}
.dl .dl-more {display:grid;gap:22px;padding:24px 0;border-top:1px solid var(--edge2);}
.dl .dl-more .dl-box {background:none;border:0;padding:0;}
.dl.dl-list .dl-hero {grid-template-columns:minmax(150px,22%) 1fr auto;gap:20px;}
.dl.dl-list .dl-hero .dl-mat {grid-row:1;grid-column:1;}
.dl.dl-list .dl-model {align-items:start;}
.dl.dl-list .dl-model h2 {font-size:18px;}
.dl.dl-list .dl-hero .sub {grid-column:1/-1;}
.dl.dl-list .dl-homeactions {flex-direction:column;gap:3px;}
.dl.dl-light {display:grid;grid-template-columns:clamp(264px,22.8vw,340px) minmax(0,1fr);gap:0;background:var(--canvas);min-height:calc(100dvh - var(--bar-height,68px) - var(--footer-height,0px));}
.dl .dl-rail {background:var(--surface);border-radius:6px 6px 0 0;padding:24px 21px;min-width:0;display:flex;flex-direction:column;gap:22px;align-items:stretch;}
.dl .dl-rail h2 {font-size:21px;font-weight:650;}
.dl .dl-tabs {display:flex;gap:20px;align-items:center;margin-block:14px 20px;border-bottom:1px solid var(--edge2);}
.dl .dl-tab {font-size:13px;font-weight:600;color:var(--secondary);border-radius:0;border-bottom:2px solid transparent;padding:9px 0;}
.dl .dl-tab[aria-pressed=true] {color:#fff;border-bottom-color:white;}
.dl .dl-tab:enabled:hover {background:none;}
.dl .dl-rail .dl-tools {gap:19px;}
.dl .dl-rail .dl-tools .dl-head {font-size:13px;color:#e3e5e8;}
.dl .dl-rail select {display:block;background:#161719;color:white;width:100%;border:1px solid #38393c;border-radius:3px;padding:11px 9px;}
.dl .dl-rail .dl-slider input {accent-color:#e4e6ea;}
.dl .dl-rail output {color:#dfe3e8;}
.dl .dl-rail .dl-text {font-size:12px;padding:4px 0;}
.dl .dl-rail .dl-actions {gap:6px;}
.dl .dl-rail .dl-option {background:transparent;color:#d7dade;border-radius:3px;font-size:12px;padding:7px 8px;border-color:#515256;}
.dl .dl-rail .dl-option[aria-pressed=true] {color:var(--action);border-color:var(--action);}
.dl .dl-lightstage {min-width:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;align-items:center;padding:24px clamp(18px,3vw,56px) 28px;gap:20px;align-self:start;position:sticky;top:var(--bar-height,62px);min-height:calc(100dvh - var(--bar-height,68px) - var(--footer-height,0px));}
.dl .dl-lightstage .dl-mat {width:min(100%,1160px);margin:0 auto;}
.dl .dl-lightstage .dl-foot {gap:12px;}
.dl .dl-lightstage .dl-foot small {flex:1;min-width:180px;}
.dl .dl-lightstage .dl-tag {color:#b0b3b8;}
.dl .dl-lightstage .dl-open-matrix {padding:7px 4px;font-size:13px;}
.dl .dl-lightstage [data-failure] {grid-row:4;}
.dl .dl-lightstage [data-revert] {border:none;background:none;color:#c3c5ca;}
.dl .dl-lightstage [data-revert]:hover {color:#fff;}
.dl .dl-dot:hover {outline:1px solid #fff;outline-offset:2px;background:var(--sample);}
.dl .dl-65 .dl-lcd-face {min-height:0;min-width:0;place-self:center;font-size:1.88cqw;}
.dl .dl-65 .dl-lcd-face span {font-size:.74cqw;}
.dl .dl-65 .dl-housing::before {
  border:1px solid #5d646b;border-radius:1.7cqw;
  background:linear-gradient(154deg,#2e3338,#262a30 62%,#22262b);
  box-shadow:inset 0 1px #ffffff0f,0 .36cqw .75cqw #0005;
}
.dl .dl-65 .dl-strip {border:1px solid #616972;background:#343940;box-shadow:inset 0 1px #ffffff10,0 .18cqw .4cqw #0004;}
.dl .dl-65 .dl-keys {border-radius:.6cqw;box-shadow:0 0 0 .45cqw #15181c,0 0 0 calc(.45cqw + 1px) #454d56;}
.dl .dl-65 .dl-key {
  --cap:#30353b;--ink:#e2e6e9;
  display:grid;place-content:stretch;align-items:start;justify-items:start;
  padding:.79cqw .72cqw 0;border-radius:.49cqw;background:none;color:var(--ink);box-shadow:none;
  font:600 1.29cqw/1.12 var(--font,system-ui);letter-spacing:.014em;overflow:hidden;
}
.dl .dl-65 .dl-key::before {
  inset:0 0 .14cqw;border-radius:.49cqw;background:var(--cap);opacity:1;
  box-shadow:inset 0 1px #ffffff0c,inset 0 -1px #0002;
}
.dl .dl-65 .dl-key::after {
  inset:auto .10cqw 0;height:.16cqw;border-radius:1px;opacity:.72;
  background:color-mix(in srgb,var(--tint,transparent) 61%,transparent);
  box-shadow:none;
}
/* Keep the molded keycap and its artwork intact. The light shines through the
   lower lip only in the lighting editor, not on the device desk or key map. */
#workspace #surface .dl-light .amg-keyboard.dl-65[data-look] .dl-key::after {
  pointer-events:none;inset:auto 7% 1px;height:clamp(2px,.36cqw,4px);
  background:var(--tint,transparent);opacity:1;border-radius:99px;
  box-shadow:0 -.13cqw .63cqw var(--tint,transparent);
}
.dl .dl-lightstage [data-reapply] {margin-inline-start:auto;}
.dl .dl-65 .dl-key[data-kind=modifier] {--cap:#3c444c;--ink:#e6ebef;}
.dl .dl-65 .dl-key[data-kind=escape] {--cap:#d9dde0;--ink:#20262c;}
html[data-theme=aemeath] .dl .dl-65 .dl-key[data-kind=escape] {--cap:#e4b9ca;--ink:#28212a;}
.dl .dl-65 .dl-key[data-kind=arrow] {--cap:#3c444c;justify-items:center;align-items:center;padding:0;font-size:1.50cqw;}
.dl .dl-65 .dl-key[data-kind=space] {--cap:#383f46;--ink:#bcc6ce;justify-items:start;align-items:end;padding:0 .78cqw .65cqw;font-size:.82cqw;}
.dl .dl-65 .dl-key.wide:not([data-kind=space]) {font-size:1.10cqw;}
.dl .dl-65 .dl-key[data-led="0"] {background:none;}
.dl .dl-65 button.dl-key:hover {outline:1px solid var(--accent);z-index:1;filter:none;}
.dl .dl-65 button.dl-key:hover::before {background:color-mix(in srgb,var(--cap) 85%,var(--accent));}
.dl .dl-65 .dl-lcd-face {background:#13191c;color:#e4f4ff;}
.dl .dl-65 .dl-lcd-face span {color:#93a5ad;}
@media(max-width:900px) {
 .dl.dl-list .dl-hero {grid-template-columns:minmax(120px,32%) 1fr;}
 .dl.dl-list .dl-homeactions {grid-column:1/-1;flex-direction:row;}
 .dl .dl-rail {padding:17px;}
 .dl .dl-lightstage {padding:16px;}
}
@media(max-width:735px) {
 .dl.dl-light {grid-template-columns:1fr;}
 .dl .dl-lightstage {grid-row:1;min-height:0;position:static;}
 .dl .dl-rail {border-radius:0;}
 .dl .dl-lightstage .dl-open-matrix span {display:none;}
 .dl.dl-home {padding-inline:12px;}
 .dl .dl-homeactions {gap:8px;}
 .dl .dl-hero {padding:16px 10px;}
 .dl .dl-homeactions .primary,.dl [data-apply].primary {padding:9px 14px;}
}
.dl [data-job] {color:#f2ca9a;overflow-wrap:anywhere;max-width:100%;}
.dl .dl-65 .dl-lcd {grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);place-content:stretch;}
.dl .dl-65 .dl-lcd-face {position:relative;display:grid;place-items:center;place-content:stretch;overflow:hidden;background:#11151a;width:96%;height:auto;aspect-ratio:240/135;place-self:center;}
.dl .dl-lcd-face :is(img,canvas) {width:100%;height:100%;object-fit:contain;position:absolute;inset:0;}
.dl .dl-65 .dl-lcd-face [data-lcd-empty] {font-size:1.2cqw;line-height:1.1;color:#87939c;}
.dl .dl-lightstage {grid-template-rows:auto minmax(0,1fr) auto auto auto;}
.dl .dl-lightstage [data-failure] {grid-row:5;}
.dl .dl-hero {gap:clamp(12px,1.85vh,22px);}
.dl.dl-list .dl-hero .dl-homeactions {grid-row:1;grid-column:3;}
@media(max-width:900px){.dl.dl-list .dl-hero .dl-homeactions{grid-row:2;grid-column:1/-1;}}
@media(max-height:810px){.dl.dl-home {padding-block:10px;gap:6px;}.dl .dl-hero {padding-block:15px;gap:12px;}.dl .dl-hero .dl-mat {width:min(98%,max(430px,186vh - 720px - 1.86 * var(--footer-height,0px)));}}

.dl .dl-looks {display:flex;align-items:center;gap:4px;margin-right:auto;flex-wrap:wrap;}
.dl .dl-look {
  display:inline-flex;gap:6px;align-items:center;min-height:32px;padding:4px 8px;
  border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);font:inherit;font-weight:600;cursor:pointer;
}
.dl .dl-look:is(:hover,:focus-visible) {background:var(--hover);color:var(--text);}
.dl .dl-look[aria-pressed=true] {border-color:color-mix(in srgb,var(--accent) 29%,transparent);background:var(--soft);color:var(--text);}
.dl .dl-look i {width:11px;height:11px;border:1px solid #83778576;border-radius:50%;background:var(--swatch);}
.dl .dl-look[data-preview-look=pink] {--swatch:linear-gradient(135deg,#f0b8d0 48%,#8cc9e0 50%);}
.dl .dl-look[data-preview-look=arctic] {--swatch:linear-gradient(135deg,#e5e7e8 48%,#f3aa4c 50%);}
.dl .dl-look[data-preview-look=cyber] {--swatch:linear-gradient(135deg,#3c354d 48%,#9c85db 50%);}
.dl .dl-looks small {padding-inline:5px;color:var(--muted);}
`;

const names = ['','常亮','触发点亮','触发熄灭','星光','飘雪','缤纷','呼吸','光谱','喷泉','交错','波浪','旋转','爆发','发射','涟漪','流动','脉冲','雨幕','穿梭','关闭'];
names[128]='逐键绘色';
const groups = {steady:'氛围',moving:'动态',typing:'按键响应',custom:'自定义',off:'关闭'};
const swatches=[
  ['#ff0000','红色','Red'],['#ff8000','橙色','Orange'],['#ffff00','黄色','Yellow'],
  ['#00ff00','绿色','Green'],['#00ffff','青色','Cyan'],['#0000ff','蓝色','Blue'],
  ['#8000ff','紫色','Purple'],['#ff88ce','爱弥斯粉','Aemeath Pink'],
  ['#ffffff','白色','White'],['#000000','黑色','Black'],
];
const drafts = new Map();
const clamp=(v,n=255)=>Math.max(0, Math.min(n,Math.round(Number(v)||0)));
const rgb = v=> Array.isArray(v)&&v.length===3?v.map(x=>clamp(x)):[0,0,0];
const hex = v=> '#'+rgb(v).map(x=>x.toString(16).padStart(2,'0')).join('');
const unhex=v=>v.replace(/^#/,'').match(/../g).map(x=>parseInt(x,16));
const physical = d=> (d?.layout?.keys||[]).filter(k=>!k.extra && k.x>=0 && k.y>=0);
const label = (e,t)=>e.named_by_user ? e.name : t(names[e.id]||e.name,e.name);
const byId = (d,s)=>d?.lighting?.effects?.find(e=>e.id===s.effect);
function session(ctx) {
  const {definition:d,lighting:l={},config={}}=ctx;
  const id = `${ctx.demo?'demo':'live'}:${d.id}`;
  if(!drafts.has(id)){
    const spec=d.lighting||{}, first=spec.effects?.[0]?.id||1;
    const base={effect:byId(d,l)?l.effect:first, brightness:clamp(l.brightness??5,spec.brightness_max??5),
      speed:clamp(l.speed??3,spec.speed_max??5),direction:spec.directions?.find(v=>v.value===l.direction)?.value??0,
      color:rgb(l.color||[72,211,231]),rainbow:!!l.rainbow,colors:{}};
    if(!byId(d,base)?.controls?.includes('rainbow'))base.rainbow=false;
    for(const k of physical(d)) if(k.led!=null && config.perkey?.[k.led]) base.colors[k.led]=rgb(config.perkey[k.led]);
    drafts.set(id,{s:structuredClone(base),saved:base,history:[],dirty:false,brush:'draw'});
  }
  return drafts.get(id);
}
function connection(ctx,st=ctx.status||{}){
  const {t}=ctx;
  if(ctx.demo) return t('演示模式','Demo');
  if(st.busy) return t('设备忙','Busy');
  if(st.linked===false && st.connection==='dongle') return t('接收器在线 · 键盘未连接','Receiver present · Keyboard not linked');
  if(st.linked!==true||!st.connection)return t('未连接','Disconnected');
  return st.connection==='wired'?t('USB 有线 · 已连接','USB · Connected'):t('2.4 GHz · 已连接','2.4 GHz · Connected');
}
function blocked(ctx,feature,st=ctx.status||{}){
  const {t}=ctx,spec=ctx.definition?.features?.[feature];
  if(!spec) return t('此型号不支持此功能','This feature is unavailable');
  if(st.busy) return t('设备正忙，稍后重试','Device busy. Try again later.');
  if(st.error) return String(st.error);
  if(st.linked===false) return t('请连接或唤醒键盘。','Connect or wake the keyboard.');
  if(ctx.demo) return '';
  if(!st.connection && !ctx.device?.connected) return t('请连接或唤醒键盘。','Connect or wake the keyboard.');
  if(spec.connections && !spec.connections.includes(st.connection||ctx.device?.connected)) return t('请使用 USB 线连接','Requires a USB cable.');
  return '';
}
function lookPicker(ctx) {
  const {t}=ctx;
  return `<div class="dl-looks" role="group" aria-label="${t('键盘外观预览','Keyboard colorway preview')}">
    <small title="${t('设备未提供外壳配色；这里只改变预览','The device does not report its colorway; preview only')}">${t('键盘外观','Keyboard colorway')}</small>
    ${Object.entries(keyboardLooks).map(([id,names])=>`<button type="button" class="dl-look" data-preview-look="${id}" aria-pressed="${id==='pink'}"><i aria-hidden="true"></i>${t(...names)}</button>`).join('')}
  </div>`;
}
function board(ctx,interactive) {
  const {t,definition:d,escape:esc}=ctx, {width:w,height:h}=d.layout;
  const is65=d.id==='leobog-amg65';
  const keys=physical(d).map(k=>{
    const tag=interactive&&k.led!=null?'button':'span';
    const style=`left:${(k.x+.033)/w*100}%;top:${(k.y+.040)/h*100}%;width:${(k.w-.066)/w*100}%;height:${((k.h||1)-.080)/h*100}%`;
    const cap=keyMaterial(ctx,k.label,k.key_index);
    return `<${tag} class="dl-key ${k.label.length>3?'wide':''}" data-tone="${cap.tone}" ${cap.arcticDark?'data-arctic-dark':''} data-kind="${cap.kind}" data-cap-material="${cap.material}" data-cap-motif="${cap.motif}" data-led="${Number(k.led)}" aria-label="${esc(k.label)}" title="${esc(k.label)} · LED ${Number(k.led)}" style="${style}">${esc(k.label)}${keyArtwork(ctx,cap)}</${tag}>`;
  }).join('');
  return `<div class="dl-mat ${is65?'dl-65 amg-keyboard':''}" ${is65?'data-look="pink"':''} role="group" aria-label="${t('键盘布局预览','Keyboard layout preview')}"><div class="dl-housing" data-report="lighting">
    <div class="dl-strip">${d.features?.matrix?'<canvas width="756" height="60" class="dl-matrix" data-report="matrix" aria-label="63 × 5"></canvas>':''}
    ${d.features?.lcd?'<div class="dl-lcd"><div class="dl-lcd-face" data-report="lcd"><span data-lcd-empty>—</span><img data-lcd-preview alt="LCD" hidden><canvas data-lcd-still width="240" height="135" hidden></canvas><canvas data-lcd-reference width="240" height="135" aria-label="LCD" hidden></canvas></div></div>':''}</div>
    ${d.id==='leobog-amg65'?`<div class="dl-mode-switch" role="img" aria-label="${t('连接模式拨杆：上蓝牙、中有线、下 2.4G','Mode switch: Bluetooth, wired, 2.4 GHz')}" title="BT / USB / 2.4G"></div>`:''}
    <div class="dl-keys" style="aspect-ratio:${Number(w)}/${Number(h)}">${keys}</div>
    </div></div>`;
}
// Hardware mode previews are approximations; they do not sample global keystrokes.
function tint(k,s,time,hit,max) {
  const x=k.x+k.w/2,y=k.y+.5, a=s.effect, v=time*(.36+s.speed*.22);
  const p=[x/16,-x/16,y/5,-y/5][s.direction]||0;
  const g=(u)=>.5+.5*Math.cos(u*Math.PI*2);
  const rad=Math.hypot(x-8,y-2.5);
  const seed=(Math.sin(k.led*145.1)*412.3)%1;
  let power=1, phase=v*.18+x*.032+y*.05;
  const age=hit?(time-hit.time)*(.5+s.speed*.15):v%1.7;
  const dx=x-(hit?.x??(3+(Math.floor(v/1.7)*5)%11)),dy=y-(hit?.y??2.5), distance=Math.hypot(dx,dy);
  switch(a){
    case 20: power=0; break;
    case 7: power=.12+.88*g(v*.52); break;
    case 8: phase=v*.24; break;
    case 6: phase=seed+v*.07; break;
    case 4: power=.04+.96*g(seed*3+v*(.26+Math.abs(seed)*.24))**7;break;
    case 5: power=.08+.92*g(y*.16+Math.sin(x*18)-v*.4)**8;break;
    case 9: power=.1+.9*g(rad*.2-v*.68)**2;break;
    case 17: power=.12+.88*g(v*.7-rad*.08)**3;break;
    case 19: power=.07+.93*Math.exp(-.14*(x-16*g(v*.29))**2);break;
    case 10: power=.15+.85*Math.max(g(p-v*.7),g(p+v*.7))**4;break;
    case 11: phase=p-v*.42;power=.18+.82*g(phase);break;
    case 12: phase=Math.atan2(y-2.5,x-8)/(2*Math.PI)+(s.direction%2?-1:1)*v*.45;power=.11+.89*g(phase);break;
    case 16: phase=p-v*.5;power=.28+.72*g(phase*2)**2;break;
    case 18: power=.08+.92*g(p*1.7+(s.direction<2?y:x)*.17-v*.84)**8;break;
    case 2: case 3: power=distance<.66?Math.max(0,1-age*1.5):0;if(a===3)power=1-power;break;
    case 13: power=distance<age*14+.6?Math.max(0,1-age):0;break;
    case 14: power=Math.abs(dy)<.6?Math.exp(-.9*(Math.abs(dx)-age*10)**2):0;break;
    case 15: power=Math.exp(-.7*(distance-age*7)**2);break;
  }
  const br=clamp(s.brightness,max)/Math.max(1,max)*power;
  if(a!==128 && (s.rainbow&&a!==1||a===6||a===8)) return `hsl(${Math.round(phase*360)} 90% ${Math.round(br*62)}%)`;
  return `rgb(${rgb(a===128?s.colors[k.led]:s.color).map(c=>Math.round(c*br)).join(',')})`;
}
function matrixAction(ctx){
  const {definition:d,t}=ctx;
  if(!d.features?.matrix)return '';
  const {width,height}=d.features.matrix;
  return `<button type="button" class="dl-open-matrix" data-customize-matrix>${appIcon("matrix")}${t('自定义点阵','Customize matrix')} <span>${Number(width)} × ${Number(height)}</span></button>`;
}
function displayJob() {
  return '<p data-job role="status" hidden></p>';
}
function decodeMatrix(entry){
  const count=entry?.frames;
  if(!Number.isInteger(count)||count<1||count>260||typeof entry.pixels!=='string'||entry.pixels.length>330000)return null;
  try{
    const raw=atob(entry.pixels);
    if(raw.length!==945*count)return null;
    const pixels=Uint8Array.from(raw,ch=>ch.charCodeAt(0));
    return {pixels,count,interval:Math.max(10,Number(entry.interval_ms)||100)};
  }catch{return null;}
}
function livePreview(ctx,local) {
  const {t}=ctx, $=q=>ctx.root.querySelector(q);
  const root=$('.dl-mat'),canvas=root.querySelector('canvas'),art=canvas?.getContext('2d');
  const keys=physical(ctx.definition),elements=root.querySelectorAll('.dl-key'),face=$('.dl-lcd-face');
  const photo=$('[data-lcd-preview]'),still=$('[data-lcd-still]'),lcdCanvas=$('[data-lcd-reference]'),mode=root.querySelector('.dl-mode-switch');
  const lcdArt=lcdCanvas?.getContext('2d');
  const editing=!!$('.dl-light'),job=$('[data-job]');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0,last=null,tintedAt=-Infinity,hit=null,paused=reduce,elapsed=0,loading=false,again=false,disposed=false,timer;
  let data={},stamp='',strip=null,settings=null,previous=-2,hadTint=false,failed=false,frameError=false;
  let reference=null,lcdReference=null,lcdPrevious=-1;
  // Bundled sample previews are separate from this session's hardware write receipts.
  async function loadReference(){
    if(!art||ctx.definition.id!=='leobog-amg65')return;
    try{
      const response=await fetch('/matrix-sample.json',{signal:ctx.signal,mode:'same-origin',redirect:'error',cache:'no-cache'});
      if(!response.ok||!active())return;
      const image=await response.json();
      if(!active()||image?.source!=='bundled_sample'||image.width!==63||image.height!==5)return;
      reference=decodeMatrix(image);
      if(reference){previous=-2;report();draw();}
      const lcd=image.lcd;
      if(!lcdArt||!Number.isInteger(lcd?.frames)||lcd.frames<2||lcd.frames>260||!Number.isInteger(lcd.columns)||lcd.columns<1||lcd.columns>16||!Number.isFinite(lcd.interval_ms)||lcd.interval_ms<20)return;
      const atlas=new Image();
      atlas.src='/lcd-sample.png';
      await atlas.decode();
      if(!active()||atlas.naturalWidth!==240*lcd.columns||atlas.naturalHeight!==135*Math.ceil(lcd.frames/lcd.columns))return;
      lcdReference={...lcd,atlas};
      report();displayPhoto();draw();
    }catch{/* Missing or invalid reference: keep the neutral, unreported surface. */}
  }
  const useReference=()=>!!(reference&&!data.matrix?.at_ms);
  const useLcdReference=()=>!!(lcdReference&&!data.lcd?.at_ms);
  const cta=$('[data-customize-matrix]');
  if(cta)cta.onclick=()=>ctx.setView('display');
  const active=()=>!disposed&&ctx.isCurrent?.()!==false;
  const connected=()=>ctx.demo||!!(ctx.status?.linked&&ctx.status?.connection&&!ctx.status?.error);
  function report(){
    const online=connected();
    if(mode)mode.dataset.position=online&&!ctx.demo?ctx.status?.connection:'offline';
    for(const key of ['matrix','lcd','lighting']){
      const cell=$(`[data-report="${key}"]`);if(!cell)continue;
      const entry=data[key];
      // The renderer tracks provenance internally without a persistent status row.
      let source='unknown';
      if(key==='matrix'&&useReference()||key==='lcd'&&useLcdReference())source='bundled_sample';
      else if(key==='lighting'&&editing&&local.dirty)source='draft';
      else if(!online)source='disconnected';
      else if(failed)source='error';
      else if(entry?.at_ms)source=ctx.demo?'demo':'confirmed';
      else if(ctx.demo)source='demo';
      cell.dataset.source=source;
    }
    const task=data.job||{},target={matrix:t('点阵','Matrix'),lcd:'LCD',boot:t('开机动画','Startup')}[task.target]||t('屏幕','Display');
    const progress=clamp((Number(task.progress)||0)*100,100);
    let msg=task.state==='running'?`${target} · ${t('正在写入','Writing')} ${progress}%`:task.state==='error'?`${target} · ${task.error||t('写入失败','Write failed')}`:'';
    if(job.textContent!==msg)job.textContent=msg;
    job.hidden=!msg;
  }
  function displayPhoto(){
    if(!photo)return;
    const ready=connected()&&!failed&&!frameError&&photo.hasAttribute('src')&&photo.complete&&photo.naturalWidth>0;
    photo.hidden=!ready||paused;still.hidden=!ready||!paused;
    if(ready&&paused)still.getContext('2d').drawImage(photo,0,0,240,135);
    const showReference=useLcdReference();
    if(lcdCanvas)lcdCanvas.hidden=!showReference;
    face.querySelector('[data-lcd-empty]').hidden=ready||showReference;
  }
  if(photo){
    photo.onload=displayPhoto;
    photo.onerror=()=>{frameError=true;displayPhoto();report();};
  }
  function draw(force=true){
    if(useLcdReference()){
      const {interval_ms,frames,columns,atlas}=lcdReference;
      const current=Math.floor(elapsed*1000/interval_ms)%frames;
      if(current!==lcdPrevious){
        lcdPrevious=current;
        lcdArt.drawImage(atlas,(current%columns)*240,Math.floor(current/columns)*135,240,135,0,0,240,135);
      }
    }
    const draft=editing&&local.dirty;
    const state=draft?local.s:connected()&&!failed?(settings||(ctx.demo?local.s:null)):null;
    if(force||elapsed-tintedAt>=.065){
      if(state||hadTint)elements.forEach((el,i)=>el.style.setProperty('--tint',state?tint(keys[i],state,elapsed,hit,ctx.definition.lighting?.brightness_max??5):'transparent'));
      hadTint=!!state;tintedAt=elapsed;
    }
    if(!art)return;
    const shown=useReference()?reference:connected()&&!failed?strip:null;
    const current=shown?Math.floor(elapsed*1000/shown.interval)%shown.count:-1;
    if(current===previous)return;
    previous=current;
    art.clearRect(0,0,756,60);
    for(let i=0;i<315;i++){
      const start=current*945+i*3,pixels=shown?.pixels;
      art.fillStyle=current<0?'#1e2226':`rgb(${pixels[start]},${pixels[start+1]},${pixels[start+2]})`;
      art.fillRect((i%63)*12+1,Math.floor(i/63)*12+1,10,10);
    }
  }
  function ingest(fresh,id){
    data=fresh;stamp=id;previous=-2;frameError=false;
    strip=decodeMatrix(data.matrix);
    const light=data.lighting?.settings;
    settings=light?{...light,effect:light.colors?128:light.effect,colors:light.colors||{}}:null;
    if(settings&&!byId(ctx.definition,settings))settings=null;
    if(photo){
      const url=data.lcd?.preview;
      if(typeof url==='string'&&/^data:image\/gif;base64,/i.test(url)){
        if(photo.getAttribute('src')!==url)photo.src=url;
      }else photo.removeAttribute('src');
    }
  }
  async function poll(){
    if(!active())return;
    if(loading){again=true;return;}
    clearTimeout(timer);loading=true;
    try{
      const meta=await ctx.api(ctx.dev('display/preview?meta=1'));
      if(!active())return;
      const id=['matrix','lcd','lighting'].map(k=>meta[k]?.at_ms??0).join(':');
      const media=meta.matrix||meta.lcd;
      if(id!==stamp||failed){
        const full=media?await ctx.api(ctx.dev('display/preview')):meta;
        if(!active())return;
        ingest(full,['matrix','lcd','lighting'].map(k=>full[k]?.at_ms??0).join(':'));
      }else data.job=meta.job;
      failed=false;
    }catch{
      if(active()){failed=true;data.job=null;previous=-2;}
    }finally{
      loading=false;
      if(active()){
        report();displayPhoto();draw();
        const delay=again?50:data.job?.state==='running'?650:6500;
        again=false;
        timer=setTimeout(()=>{if(!document.hidden)poll();},delay);
      }
    }
  }
  function tick(now){
    if(!root.isConnected||paused)return;
    if(last!==null&&!document.hidden)elapsed+=Math.max(0,now-last)/1000;
    last=now;
    if(!document.hidden)draw(false);
    frame=requestAnimationFrame(tick);
  }
  const toggle=$('[data-pause]');
  function run(){
    cancelAnimationFrame(frame);last=null;
    toggle.textContent=paused?t('播放预览','Play preview'):t('暂停预览','Pause preview');
    displayPhoto();
    if(!paused)frame=requestAnimationFrame(tick);
  }
  toggle.onclick=()=>{paused=!paused;run();};
  ctx.root.addEventListener('studio:status',()=>{report();displayPhoto();draw();poll();},{signal:ctx.signal});
  document.addEventListener('visibilitychange',()=>{last=null;if(!document.hidden&&active())poll();},{signal:ctx.signal});
  ctx.onDispose?.(()=>{disposed=true;paused=true;cancelAnimationFrame(frame);clearTimeout(timer);if(photo){photo.onload=null;photo.onerror=null;}});
  report();draw();run();loadReference();poll();
  return {draw(){report();draw();},poll,react(k){hit={x:k.x+k.w/2,y:k.y+.5,time:elapsed};draw();}};
}

function aemeathFeature(ctx){
  const {t}=ctx;
  return `<div data-aemeath-feature role="group" aria-label="${t('爱弥斯','Aemeath')}">
    <img class="ae-cover-subject" src="./orbits.svg" data-aemeath-poster alt="" loading="lazy" decoding="async">
    <div class="ae-cover-lettering"><img data-aemeath-title src="./wordmark.svg" alt="${t('爱弥斯','Aemeath')}" decoding="async" loading="lazy"></div>
  </div>`;
}
export function renderDevices(ctx){
  const {root,t,devices=[],definition:d,escape:esc,device}=ctx;
  const features=d?.features||{};
  const list=devices.map(v=>`<button class="dl-device" data-device="${esc(v.id)}" aria-pressed="${v.id===device?.id}"><span>${esc(v.vendor||'')} <strong>${esc(v.name||v.id)}</strong></span><span class="dl-badge ${v.connected?'':'warn'}">${ctx.demo?t('演示','Demo'):!v.connected?t('离线','Offline'):v.connected==='wired'?'USB':'2.4 GHz'}</span></button>`).join('');
  const specs=[
    ['lighting',t('背光','Backlight'),`${d?.lighting?.effects?.length??0} ${t('种灯效','effects')}`],
    ['keymap',t('布局','Layout'),`${physical(d).length} ${t('键','keys')}`],
    ['matrix',t('点阵屏','Matrix'),`${features.matrix?.width} × ${features.matrix?.height}`],
    ['lcd','LCD',`${features.lcd?.width} × ${features.lcd?.height}`],
    ['macros',t('宏存储','Macros'),`${features.macros?.slots} ${t('个槽位','slots')}`]
  ].filter(([key])=>features[key]);
  const configure=features.lighting?'lighting':features.keymap?'keys':'settings';
  root.innerHTML=`<style>${css}</style><div class="dl dl-home">
    <div class="dl-homebar"><div class="dl-info">${devices.length>1?`<label>${t('选择设备','Choose device')} <select data-choose>${devices.map(v=>`<option value="${esc(v.id)}" ${v.id===device?.id?'selected':''}>${esc(v.name||v.id)}</option>`).join('')}</select></label>`:''}</div>
    ${d?.id==='leobog-amg65'?lookPicker(ctx):''}
    <div class="dl-actions">${[['grid',t('图块视图','Tile view')],['list',t('列表视图','List view')],['scan',t('重新扫描','Scan again')]].map(([key,title])=>`<button class="dl-icon" title="${title}" aria-label="${title}" ${key==='scan'?'data-scan':`data-layout="${key}"`}>${appIcon(key)}</button>`).join('')}</div></div>
    ${d?.layout?`<section class="dl-hero">
      <div class="dl-hero-intro"><div class="dl-model"><h2><span class="ae-make">${esc(d.vendor)}</span> ${esc(d.name)}</h2><span data-state class="dl-badge"></span></div>${d.id==='leobog-amg65'?aemeathFeature(ctx):''}</div>
      ${board(ctx,false)}${displayJob()}
      <div class="dl-homeactions"><button class="btn primary" data-configure data-go="${configure}">${t('配置设备','Configure')}</button>${matrixAction(ctx)}</div>
    </section>`:`<p class="dl-empty">${t('未找到键盘定义。请检查本地文件，再重新扫描。','No device definitions found. Check the local files and scan again.')}</p>`}
    <p class="dl-error" role="alert" data-failure></p>
    <div class="dl-homefoot">${d?.layout?`<button class="dl-text" data-pause></button>`:''}
      <button class="dl-text" data-device-info aria-expanded="false">${t('设备详情','Device details')} <span>⌄</span></button></div>
    <div class="dl-more" hidden>
      <p data-guidance class="sub"></p>
      ${list?`<div class="dl-info">${list}</div>`:''}
      ${d?.layout?`<div class="dl-spec">${specs.map(([key,title,value])=>`<div><small>${title}</small><strong>${esc(value)}</strong><small data-availability="${key}"></small></div>`).join('')}</div>
      <div class="dl-foot"><span class="dl-tag" data-transport></span><div class="dl-actions">
      ${features.keymap?`<button class="btn" data-go="keys">${t('改键','Remap keys')}</button>`:''}
      ${features.settings?`<button class="btn" data-go="settings">${t('设备设置','Device settings')}</button>`:''}
      </div></div>`:''}
    </div></div>`;
  const $=sel=>root.querySelector(sel);
  const act=async(btn,fn)=>{
    btn.disabled=true;
    try{await fn();}
    catch(e){if(ctx.isCurrent?.()!==false)$('[data-failure]').textContent=e.message;}
    finally{btn.disabled=false;}
  };
  function layout(name){
    $('.dl-home').classList.toggle('dl-list',name==='list');
    root.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===name)));
  }
  layout('grid');
  root.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>layout(b.dataset.layout));
  $('[data-device-info]').onclick=ev=>{
    const part=$('.dl-more');
    part.hidden=!part.hidden;
    ev.currentTarget.setAttribute('aria-expanded',String(!part.hidden));
    if(!part.hidden)part.scrollIntoView({block:'nearest'});
  };
  $('[data-scan]').onclick=e=>act(e.currentTarget,()=>ctx.refresh());
  if($('[data-choose]'))$('[data-choose]').onchange=e=>act(e.currentTarget,()=>ctx.setDevice(e.target.value));
  root.querySelectorAll('[data-device]').forEach(b=>b.onclick=()=>act(b,()=>ctx.setDevice(b.dataset.device)));
  root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>ctx.setView(b.dataset.go));
  deviceFiles(ctx,act);
  if(!d?.layout)return;
  const hero=$('.dl-mat');
  hero.tabIndex=0;hero.setAttribute('role','button');
  hero.setAttribute('aria-label',`${t('配置设备','Configure')} ${d.name}`);
  hero.onclick=()=>ctx.setView(configure);
  hero.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();hero.click();}};
  syncKeyboardLook(ctx,$('.dl-65'));
  livePreview(ctx,{s:session(ctx).saved});
  function update(){
    const st=ctx.status||{}, kind=st.connection||device?.connected;
    const info=d.connections?.find(c=>c.type===kind);
    $('[data-state]').textContent=connection(ctx);
    $('[data-state]').classList.toggle('warn',!ctx.demo&&(!kind||st.linked===false));
    $('[data-transport]').textContent=[d.protocol?.toUpperCase(),info?.vid,info?.pid].filter(Boolean).join('  /  ');
    $('[data-guidance]').textContent=ctx.demo?'':
      st.error||(!kind||st.linked===false?t('接入数据线或唤醒键盘，再重新扫描。','Connect a data cable or wake the keyboard, then scan again.'):
      kind==='dongle'?t('点阵和 LCD 上传需连接 USB 数据线。','Use USB for matrix and LCD uploads.'):'');
    root.querySelectorAll('[data-availability]').forEach(el=>{
      const k=el.dataset.availability;
      el.textContent=ctx.demo?t('模拟','Simulated'):!kind||st.linked===false?t('离线','Offline'):st.busy?t('忙碌','Busy'):
        blocked(ctx,k)?t('需 USB 连接','USB required'):t('可用','Available');
    });
  }
  update();root.addEventListener('studio:status',update,{signal:ctx.signal});
}
import {mountLightingProfiles} from './lighting-profiles.js';
export function renderLighting(ctx){
  const {root,definition:d,t,escape:esc}=ctx;
  const spec=d?.lighting, effects=spec?.effects||[];
  if(!effects.length||!d?.layout){
    root.innerHTML=`<p class="muted">${t('此设备没有可用的灯光定义，请检查设备连接。','No lighting definition available. Check your device.')}</p>`;
    return;
  }
  const local=session(ctx), keys=physical(d), $=s=>root.querySelector(s);
  const all=(s,fn)=>root.querySelectorAll(s).forEach(fn);
  const current=()=>byId(d,local.s)||effects[0];
  let writing=false,timer,queued=null,retry=null,revision=0,eligibleAt=0;
  const active=()=>ctx.isCurrent?.()!==false;
  root.innerHTML=`<style>${css}</style><div class="dl dl-light">
    <aside class="dl-rail">
      <div><h2>${t('灯光','Lighting')}</h2><div data-effects></div></div>
      <section class='dl-slot' data-profile-host></section>
      <div class="dl-head"><h3 data-title></h3><button class="dl-text" data-rename>${t('重命名','Rename')}</button></div>
      <form class="dl-slot" hidden data-naming><input type="text" name="customName" maxlength="40" aria-label="${t('灯效名称','Effect name')}" placeholder="${t('留空恢复默认名','Leave blank to reset')}"><div class="dl-actions"><button type="submit" class="btn">${t('保存名称','Save name')}</button><button type="button" class="btn" data-cancel>${t('取消','Cancel')}</button></div></form>
      <fieldset class="dl-tools" data-settings></fieldset><p class="sub" data-note></p>
    </aside>
    <section class="dl-lightstage">
      <div class="dl-head"><div class="dl-info"><span class="dl-tag">${esc(d.name)}</span><span class="dl-badge" data-state></span></div>
      <div class="dl-actions">${matrixAction(ctx)}<button class="dl-text" data-pause></button></div></div>
      ${board(ctx,true)}${displayJob()}
      <div class="dl-foot"><small data-hint role="status" hidden></small>
        <button type="button" class="dl-text" data-reapply hidden>${t('重发当前灯效','Resend effect')}</button>
        <button type="button" class="btn" data-retry hidden>${t('重试','Retry')}</button></div>
      <p class="dl-error" role="alert" data-failure></p>
    </section></div>`;
  syncKeyboardLook(ctx,$('.dl-65'));
  const preview=livePreview(ctx,local);
  function update(){
    const e=current(), reason=blocked(ctx,e.perkey?'perkey':'lighting');
    const pending=writing||!!queued;
    $('[data-retry]').hidden=!retry||pending;
    $('[data-retry]').disabled=!!reason;
    $('[data-reapply]').hidden=!!e.perkey||!!retry;
    $('[data-reapply]').disabled=!!reason||pending||local.dirty;
    $('[data-hint]').hidden=!pending;
    $('[data-hint]').textContent=writing?t('正在应用…','Applying…'):queued?t('等待应用…','Pending…'):'';
    $('[data-state]').textContent=connection(ctx);
    $('[data-state]').classList.toggle('warn',!!reason);
    if($('[data-undo]')) $('[data-undo]').disabled=!local.history.length;
    if($('[data-count]')) $('[data-count]').textContent=`${keys.filter(k=>local.s.colors[k.led]?.some(Boolean)).length} / ${keys.length}`;
  }
  function changed(send=true){
    local.dirty=true;revision++;preview.draw();update();
    if(send)queueCurrent();
  }
  function queueCurrent(){
    queued={snapshot:structuredClone(local.s),revision};
    retry=null;eligibleAt=performance.now()+150;
    $('[data-failure]').textContent='';update();
    arm();
  }
  function arm(){
    clearTimeout(timer);
    if(active()&&queued&&!writing)timer=setTimeout(applyPending,Math.max(0,eligibleAt-performance.now()));
  }
  async function applyPending(){
    if(!active()||writing||!queued)return;
    const item=queued,snapshot=item.snapshot;
    queued=null;
    const e=byId(d,snapshot);
    if(!e)return;
    const route=e.perkey?'perkey':'lighting';
    const {colors,...lighting}=snapshot;
    if(!e.controls?.includes('rainbow'))lighting.rainbow=false;
    const payload=e.perkey?{colors,brightness:snapshot.brightness}:lighting;
    writing=true;update();
    try{
      // Join the app's in-flight status read. Only retry a busy preflight, never
      // a write or a disconnected device. Newer committed edits supersede this one.
      const delays=[100,200,350];
      for(let attempt=0;;attempt++){
        if(!active()||queued||current().id!==e.id)return;
        const st=await ctx.refreshStatus();
        if(!active()||current().id!==e.id)return;
        if(st.busy&&!st.error&&st.linked!==false&&attempt<delays.length){
          await new Promise(resolve=>setTimeout(resolve,delays[attempt]));
          continue;
        }
        const reason=blocked(ctx,route,st);
        if(reason)throw new Error(reason);
        if(!ctx.demo&&(st.linked!==true||!st.connection))throw new Error(t('请连接或唤醒键盘。','Connect or wake the keyboard.'));
        break;
      }
      if(queued)return;
      const reply=await ctx.api(ctx.dev(route),payload);
      if(reply?.ok===false)throw new Error(reply.error||t('设备未应答','No response'));
      local.saved=snapshot;
      if(revision===item.revision)local.dirty=false;
    }catch(err){
      if(active()){
        retry=queued||item;queued=null;
        $('[data-failure]').textContent=t('未写入：','Not saved: ')+err.message;
      }
    }finally{
      writing=false;
      if(active()){update();preview.poll();arm();}
    }
  }
  ctx.onDispose?.(()=>{
    clearTimeout(timer);queued=null;
    if(local.dirty){
      local.s=structuredClone(local.saved);local.history=[];local.dirty=false;
    }
  });
  $('[data-reapply]').onclick=()=>{
    if(!active()||current().perkey||retry||queued||writing||local.dirty||blocked(ctx,'lighting'))return;
    queueCurrent();
  };
  $('[data-retry]').onclick=()=>{
    if(!active()||!retry||queued||writing||$('[data-retry]').disabled)return;
    queued=retry;retry=null;eligibleAt=performance.now();
    $('[data-failure]').textContent='';update();arm();
  };
  function remember(){
    local.history.push(structuredClone(local.s.colors));
    if(local.history.length>60)local.history.shift();
  }
  function library(){
  const preset=effects.filter(e=>!e.perkey),custom=effects.find(e=>e.perkey);
  const groupIds=[...new Set([...(spec.groups||[]).map(g=>g.id),...preset.map(e=>e.group)])];
  const options=groupIds.map(g=>{
    const items=preset.filter(e=>e.group===g);
    if(!items.length)return '';
    const name=spec.groups?.find(o=>o.id===g)?.name||g||'';
    return `<optgroup label="${esc(t(groups[g]||name,name))}">${items.map(e=>`<option value="${Number(e.id)}">${esc(label(e,t))}</option>`).join('')}</optgroup>`;
  }).join('');
  $('[data-effects]').innerHTML=`<div class="dl-tabs">${preset.length?`<button class="dl-tab" data-tab="preset">${t('预设','Presets')}</button>`:''}
  ${custom?`<button class="dl-tab" data-tab="paint" data-effect="${Number(custom.id)}">${t('逐键绘色','Per-key')}</button>`:''}</div>
  <label class="dl-slot" data-presets><small>${t('效果','Effect')}</small><select data-effect-picker>${options}</select></label>`;
  function choose(id){
    if(id==null||id===local.s.effect)return;
    local.s.effect=id;
    if(id===custom?.id){
      clearTimeout(timer);queued=null;retry=null;
      $('[data-failure]').textContent='';
    }else local.lastPreset=id;
    local.brush='draw';settings();changed(id!==custom?.id);
  }
  if(custom)$('[data-tab=paint]').onclick=()=>choose(custom.id);
  if(preset.length)$('[data-tab=preset]').onclick=()=>choose(current().perkey?local.lastPreset??preset[0].id:current().id);
  $('[data-effect-picker]').onchange=ev=>choose(Number(ev.target.value));
}
  function settings(){
    const e=current(),s=local.s,has=k=>e.controls?.includes(k);
    if(!has('rainbow'))s.rainbow=false;
    $('[data-naming]').hidden=true;
    $('[data-title]').textContent=label(e,t);
    $('.dl-keys').classList.toggle('paint',!!e.perkey);
    all('[data-tab]',b=>b.setAttribute('aria-pressed',String((b.dataset.tab==='paint')===!!e.perkey)));
    $('[data-presets]').hidden=!!e.perkey;
    if(!e.perkey){$('[data-effect-picker]').value=String(e.id);local.lastPreset=e.id;}
    all('.dl-key',b=>{b.tabIndex=e.perkey||e.group==='typing'?0:-1;});
    const slider=(k,name,max)=>`<label class="dl-slider"><span class="dl-head">${name}<output data-value="${k}">${s[k]} / ${max}</output></span><input aria-label="${name}" type="range" name="${k}" min="0" max="${max}" step="1" value="${s[k]}"></label>`;
    const h=hex(s.color);
    $('[data-settings]').innerHTML=`
      ${has('brightness')?slider('brightness',t('亮度','Brightness'),clamp(spec.brightness_max??5)):''}
      ${has('speed')?slider('speed',t('速度','Speed'),clamp(spec.speed_max??5)):''}
      ${has('direction')?`<label class="dl-head">${t('方向','Direction')}<select name="direction">${spec.directions.map(o=>`<option value="${Number(o.value)}" ${o.value===s.direction?'selected':''}>${esc(t(['向右','向左','向上','向下'][o.value]||o.name,o.name))}</option>`).join('')}</select></label>`:''}
      ${has('rainbow')?`<label class="dl-info"><input type="checkbox" name="rainbow" ${s.rainbow?'checked':''}>${t('多彩模式','Rainbow colours')}</label>`:''}
      ${has('color')?`<div class="dl-slot"><div class="dl-head"><span>${e.perkey?t('画笔颜色','Brush colour'):t('灯光颜色','Colour')}</span><div class="dl-hue"><input type="color" name="color" aria-label="RGB" value="${h}"><input type="text" name="hex" aria-label="Hex" maxlength="7" value="${h}"></div></div><div class="dl-hue">${swatches.map(([c,zh,en])=>{const name=`${t(zh,en)} · ${c.toUpperCase()}`;return `<button type="button" class="dl-dot" data-color="${c}" aria-label="${name}" title="${name}" style="--sample:${c}" aria-pressed="${c===h}"></button>`}).join('')}</div></div>`:''}
      ${e.perkey?`<div class="dl-head"><span>${t('已点亮','Lit keys')}</span><output data-count></output></div><div class="dl-actions">${[['draw',t('画笔','Brush')],['erase',t('橡皮','Eraser')],['pick',t('取色','Picker')]].map(([key,title])=>`<button class="dl-option" data-brush="${key}" aria-pressed="${key===local.brush}">${title}</button>`).join('')}</div>
      <div class="dl-actions"><button class="dl-option" data-fill>${t('全部填充','Fill all')}</button><button class="dl-option" data-clear>${t('全部清空','Clear')}</button><button class="dl-option" data-undo>${t('撤销一笔','Undo stroke')}</button></div>`:''}`;
    $('[data-note]').textContent=e.perkey?t('拖动绘色，右键擦除。空白键不亮。','Drag to paint, right-click to erase. Blank keys stay off.'):
      e.group==='typing'?t('点按键帽试效果','Click a cap to try the effect'):'';
    all('[type=range]',el=>{
      el.oninput=()=>{s[el.name]=+el.value;$(`[data-value="${el.name}"]`).textContent=`${el.value} / ${el.max}`;changed(false);};
      el.onchange=()=>{s[el.name]=+el.value;changed();};
    });
    if(has('direction')) $('[name=direction]').onchange=ev=>{s.direction=+ev.target.value;changed();};
    if(has('rainbow')) $('[name=rainbow]').onchange=ev=>{s.rainbow=ev.target.checked;changed();};
    if(has('color')){
      $('[name=color]').oninput=ev=>setColor(ev.target.value,false);
      $('[name=color]').onchange=ev=>setColor(ev.target.value);
      $('[name=hex]').onchange=ev=>{
        const v=ev.target.value.trim();
        if(!/^#?[0-9a-f]{6}$/i.test(v)){ev.target.value=hex(s.color);ctx.toast(t('请输入六位十六进制颜色','Use a six-digit hex colour'),true);return;}
        setColor(v);
      };
      all('[data-color]',b=>b.onclick=()=>setColor(b.dataset.color));
    }
    if(e.perkey){
      all('[data-brush]',b=>b.onclick=()=>brush(b.dataset.brush));
      $('[data-fill]').onclick=()=>{remember();for(const k of keys)if(k.led!=null)s.colors[k.led]=s.color.slice();changed();};
      $('[data-clear]').onclick=()=>{remember();s.colors={};changed();};
      $('[data-undo]').onclick=()=>{if(local.history.length){s.colors=local.history.pop();changed();}};
    }
    update();preview.draw();
  }
  function brush(key){
    local.brush=key;all('[data-brush]',b=>b.setAttribute('aria-pressed',String(key===b.dataset.brush)));
  }
  function setColor(value,send=true){
    local.s.color=unhex(value);
    if(!current().perkey)local.s.rainbow=false;
    if($('[name=rainbow]'))$('[name=rainbow]').checked=false;
    const h=hex(local.s.color);$('[name=color]').value=h;$('[name=hex]').value=h;
    all('[data-color]',b=>b.setAttribute('aria-pressed',String(b.dataset.color===h)));
    brush('draw');
    if(!current().perkey)changed(send);
  }
  function paint(el,right,start){
    if(!el)return false;
    const led=+el.dataset.led, key=keys.find(k=>k.led===led);
    if(!key)return false;
    if(!current().perkey){if(current().group==='typing')preview.react(key);return false;}
    const colors=local.s.colors;
    if(!right&&local.brush==='pick'){setColor(hex(colors[led]),false);return false;}
    const erase=right||local.brush==='erase';
    if(erase?!Object.hasOwn(colors,led):colors[led]?.every((v,i)=>v===local.s.color[i]))return false;
    if(start)remember();
    if(erase)delete colors[led];else colors[led]=local.s.color.slice();
    changed(false);return true;
  }
  const pad=$('.dl-keys');
  let held=null,last=null,stroke=null;
  pad.oncontextmenu=ev=>{if(current().perkey)ev.preventDefault();};
  pad.onpointerdown=ev=>{
    const el=ev.target.closest('button[data-led]');
    if(!el||ev.button===1||held!==null)return;
    if(current().perkey&&(local.brush!=='pick'||ev.button===2)){
      held=ev.pointerId;last=el;stroke={before:structuredClone(local.s.colors),touched:false,history:local.history.slice()};
      pad.setPointerCapture(held);
      stroke.touched=paint(el,ev.button===2,true);
    }else paint(el,ev.button===2,true);
  };
  pad.onpointermove=ev=>{
    if(held!==ev.pointerId||!ev.buttons)return;
    const el=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-led]');
    if(el&&el!==last&&pad.contains(el)){last=el;stroke.touched=paint(el,!!(ev.buttons&2),!stroke.touched)||stroke.touched;}
  };
  function finishStroke(ev,commit){
    if(held!==ev.pointerId)return;
    const done=stroke;stroke=null;held=null;last=null;
    if(!done?.touched)return;
    if(commit)queueCurrent();
    else{
      local.s.colors=done.before;local.history=done.history;
      local.dirty=JSON.stringify(local.s)!==JSON.stringify(local.saved);
      preview.draw();update();
    }
  }
  pad.onpointerup=ev=>finishStroke(ev,true);
  pad.onpointercancel=ev=>finishStroke(ev,false);
  pad.onlostpointercapture=ev=>finishStroke(ev,false);
  pad.onclick=ev=>{if(!ev.detail&&paint(ev.target.closest('button[data-led]'),false,true))queueCurrent();};
  $('[data-rename]').onclick=()=>{
    $('[data-naming]').hidden=false;
    const name=$('[name=customName]');name.value=label(current(),t);name.focus();name.select();
  };
  $('[data-cancel]').onclick=()=>{$('[data-naming]').hidden=true;};
  $('[data-naming]').onsubmit=async ev=>{
    ev.preventDefault();
    const e=current(),value=$('[name=customName]').value.trim(), btn=$('[data-naming] [type=submit]');
    btn.disabled=true;
    try{
      if(!ctx.demo)await ctx.api(ctx.dev(`effects/${e.id}/name`),{name:value});
      if(!e.original)e.original=e.named_by_user?`#${e.id}`:e.name;
      e.name=value||e.original;e.named_by_user=!!value;
      if(!value&&!ctx.demo){
        const result=await ctx.api(ctx.dev());
        e.name=result.definition.lighting.effects.find(o=>o.id===e.id)?.name||e.original;
      }
      if(ctx.isCurrent?.()!==false){library();settings();}
    }catch(err){ctx.toast(err.message,true);}finally{btn.disabled=false;}
  };
  root.addEventListener('studio:status',update,{signal:ctx.signal});
  library();settings();
  mountLightingProfiles(ctx,$('[data-profile-host]'),keys,()=>local.s,state=>{
    if(!active()||held!==null)return;
    local.s=state;local.history=[];local.brush='draw';
    settings();changed();
  });
}

function deviceFiles(ctx,act) {
  const {root,t,inventory={},device,escape:esc}=ctx;
  const wrap=document.createElement('section');
  wrap.className='dl-box dl-slot';
  const issues=(inventory.problems||[]).map(p=>`<p class="dl-error">${esc(String(p.file))} · ${esc(String(p.error))}</p>`).join('');
  wrap.innerHTML=`<div class="dl-head"><h3>${t('本地设备定义','Local device profiles')}</h3><div class="dl-actions"><button class="dl-option" data-folder ${ctx.demo?'disabled':''}>${t('打开目录','Open folder')}</button><button class="dl-option" data-reload>${t('重新载入定义','Reload profiles')}</button></div></div>
    <small style="overflow-wrap:anywhere">${esc(inventory.user_folder||'')}</small>${issues}
    ${device?`<details><summary style="cursor:pointer">${t('设备照片','Device photo')}</summary><div class="dl-slot" style="margin-top:12px"><img data-photo hidden style="max-width:100%;max-height:180px" alt="${esc(device.name)}"><small>${ctx.demo?t('模拟模式不保存照片。','Photos are not saved in demo mode.'):t('仅保存在本机。选择后点击保存，将替换当前照片。','Local only. Saving replaces the current photo.')}</small>
    <div class="dl-actions"><input type="file" aria-label="${t('选择照片','Choose a photo')}" accept="image/png,image/jpeg,image/webp" style="max-width:100%" ${ctx.demo?'disabled':''}><button class="dl-option" data-save-photo disabled>${t('保存照片','Save photo')}</button></div></div></details>`:''}`;
  root.querySelector('.dl-more').append(wrap);
  const $=sel=>wrap.querySelector(sel);
  $('[data-folder]').onclick=e=>act(e.currentTarget,()=>ctx.api('/api/open-user-folder',{}));
  $('[data-reload]').onclick=e=>act(e.currentTarget,async()=>{
    await ctx.api('/api/reload',{});
    await ctx.refresh();
  });
  if(!device)return;
  const image=$('[data-photo]'),save=$('[data-save-photo]'),input=$('input[type=file]');
  let url='',loaded=false;
  const show=file=>{
    if(url)URL.revokeObjectURL(url);
    url=URL.createObjectURL(file);image.src=url;image.hidden=false;
  };
  ctx.onDispose?.(()=>{if(url)URL.revokeObjectURL(url);});
  $('details').ontoggle=async function(){
    if(!this.open||!device.has_product||loaded||input.files.length)return;
    loaded=true;
    try{
      const blob=await ctx.api(ctx.dev('product'));
      if(!input.files.length&&ctx.isCurrent())show(blob);
    }catch(err){loaded=false;ctx.toast(err.message,true);}
  };
  input.onchange=()=>{
    const file=input.files[0];save.disabled=true;
    if(!file)return;
    if(file.size>40*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type)){ctx.toast(t('请选择不超过 40 MiB 的 PNG、JPEG 或 WebP。','Choose a PNG, JPEG or WebP up to 40 MiB.'),true);return;}
    show(file);save.disabled=false;
  };
  save.onclick=async()=>{
    const file=input.files[0];if(!file||ctx.demo)return;
    save.disabled=true;input.disabled=true;
    try{await ctx.api(ctx.dev('product'),file);device.has_product=true;loaded=true;ctx.toast(t('设备照片已保存','Device photo saved'));}
    catch(err){save.disabled=false;ctx.toast(err.message,true);}
    finally{input.disabled=false;}
  };
}

