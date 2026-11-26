#!/usr/bin/env python3
"""Vision defect battery for crooked-nook render-sweep — OpenRouter gemini-2.5-flash, threaded.
Proven pattern: jalisgo/painting-pnw fallback (lane vision router saturation). Machine verdict lines."""
import os, json, base64, glob, urllib.request, concurrent.futures as cf

ENV = {}
for line in open(os.path.expanduser("~/.hermes/.env")):
    line = line.strip()
    if line.startswith("OPENROUTER_API_KEY="):
        ENV["key"] = line.split("=", 1)[1].strip().strip('"').strip("'")

Q = ("This is a full-page {tag} ({w}px wide) screenshot of a small-town bookstore website "
     "(deep pine green hero/footer, parchment body, marigold accents, serif display type, "
     "dashed route motifs, book-spine shelf strips, ticket-shaped dashed cards). "
     "List every visual or layout DEFECT: misaligned columns/grids, text overflowing or clipped, "
     "uneven margins or spacing, overlapping elements, broken nav/footer, inconsistent widths, "
     "garbled characters. Do NOT flag: faint stars behind hero text (intentional decor), the dashed "
     "route line crossing behind the pin dot, book-spine color strips (intentional graphic band), "
     "blank or partly-loaded Google map tiles (capture artifact), the dashed border on ticket cards, "
     "dashed-line end asymmetry, ordinary responsive text wrapping, footer © year 2026, one-pixel "
     "nits, hyphen line breaks. If the only abnormal thing is blank map tiles, answer exactly "
     "VERDICT: MAP-BLANK. Otherwise answer exactly VERDICT: CLEAN or VERDICT: DEFECTS followed by "
     "the numbered defect list (name the section and what exactly is wrong).")

def call(path):
    tag = "desktop" if "_desktop" in path else "mobile"
    w = 1280 if tag == "desktop" else 390
    with open(path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode()
    body = json.dumps({
        "model": "google/gemini-2.5-flash",
        "temperature": 0.2,
        "messages": [{"role": "user", "content": [
            {"type": "text", "text": Q.format(tag=tag, w=w)},
            {"type": "image_url", "image_url": {"url": "data:image/png;base64," + b64}}]}],
    }).encode()
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/chat/completions", data=body,
        headers={"Authorization": "Bearer " + ENV["key"], "Content-Type": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            txt = d["choices"][0]["message"]["content"]
            return {"shot": os.path.basename(path), "verdict_line": txt.strip()}
        except Exception as e:
            err = str(e)[:120]
    return {"shot": os.path.basename(path), "verdict_line": "VERDICT: ERROR " + err}

shots = sorted(glob.glob("shots/*_desktop.png") + glob.glob("shots/*_mobile.png"))
with cf.ThreadPoolExecutor(5) as ex:
    results = list(ex.map(call, shots))
json.dump(results, open("shots/vision-results.json", "w"), indent=1)
for r in results:
    v = r["verdict_line"].split("\n")[0] if r["verdict_line"] else "?"
    line = [l for l in r["verdict_line"].splitlines() if "VERDICT" in l]
    print(r["shot"], "->", (line[0] if line else v)[:110])
