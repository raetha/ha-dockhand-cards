"""The cards at their extremes: every option on, long names, German, narrow, and text at 200%.

    python3 extremes.py [--show]

Measures rather than looks: content reaching past its card, items of a row overlapping, what the
keyboard reaches and whether its focus shows, and axe-core at a narrow and a wide size in both
themes. Exits 1 on any finding. `--show` prints pictures (narrow, large text, forced colors) as
WebP for reading from a CI log (read-log.py).
"""

import asyncio
import base64
import io
import os
import sys

from PIL import Image
from playwright.async_api import async_playwright

import a11y

SHOW = "--show" in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
ONE = {"exclude_device_ids": ["env_2", "env_3", "env_4"]}
ENV_ALL = ["container_counts", "metrics", "resources", "events_summary", "recent_events", "top_containers", "history_chart", "disk_usage"]
STACK_BADGES = ["container_count", "updates", "type", "tags", "cpu", "memory", "environment", "controls"]
CONTAINER_BADGES = ["health", "updates", "vulnerabilities", "cpu", "memory", "environment", "tags", "controls"]
CARDS = {
    "environment full": ("dockhand-environment-card", {"device_id": "env_1", "mode": "full"}),
    "environment custom": ("dockhand-environment-card", {"device_id": "env_1", "mode": "custom", "custom_sections": ENV_ALL}),
    "environment compact": ("dockhand-environment-card", {"device_id": "env_2", "mode": "compact"}),
    "vulnerability one": ("dockhand-vulnerability-card", ONE),
    "vulnerability all": ("dockhand-vulnerability-card", {}),
    "stack": ("dockhand-stack-card", {"device_id": "stack_1_core"}),
    "container": ("dockhand-container-card", {"device_id": "container_1_web"}),
    "stacks": ("dockhand-stacks-card", {"visible_badges": STACK_BADGES, "group_by": "status"}),
    "containers": ("dockhand-containers-card", {"visible_badges": CONTAINER_BADGES, "group_by": "status"}),
    "containers chips": ("dockhand-containers-card", {"layout": "chips", "visible_badges": CONTAINER_BADGES}),
    "updates": ("dockhand-updates-card", {"group_by": "none"}),
    "schedules": ("dockhand-schedules-card", {"visible_badges": ["next_run", "environment", "controls"], "group_by": "status"}),
}
OVERVIEW = {f"show_{s}": True for s in ("environments", "vulnerabilities", "stacks", "containers", "updates", "schedules")}

LONG_NAMES = """() => {
  const h = window.__hass;
  const longer = (n) => `${n}-production-frontend-service-1`;
  for (const d of Object.values(h.devices)) {
    d.identifiers = d.identifiers.map(([dom, id]) => [dom, /_(container|stack)_\\d+_/.test(id) ? longer(id) : id]);
    if (/ (Containers|Stacks) – /.test(d.name)) d.name = longer(d.name);
    if (/^env_\\d+$/.test(d.id)) d.name = `${d.name} Frankfurt datacenter primary host`;
  }
  for (const s of Object.values(h.states)) {
    if (Array.isArray(s.attributes.containers)) s.attributes.containers = s.attributes.containers.map(longer);
    if (s.attributes.top_containers) s.attributes.top_containers = s.attributes.top_containers.map((c) => ({ ...c, name: longer(c.name) }));
    if (s.attributes.recent_events) s.attributes.recent_events = s.attributes.recent_events.map((c) => ({ ...c, container_name: longer(c.container_name) }));
  }
}"""
LANGUAGE = """(language) => {
  document.documentElement.lang = language;
  Object.assign(window.__hass, { language, locale: { ...window.__hass.locale, language } });
}"""
LARGE_TEXT = """() => {
  const css = getComputedStyle(document.documentElement);
  for (const s of ['xs', 's', 'm', 'l', 'xl', '2xl']) {
    const name = `--ha-font-size-${s}`;
    document.documentElement.style.setProperty(name, `${parseFloat(css.getPropertyValue(name)) * 2}px`);
  }
}"""
REFRESH = "() => { for (const e of document.querySelectorAll('.card-slot > *')) e.hass = { ...window.__hass }; }"

LAYOUT = """(id) => {
  const out = [];
  const name = (e) => `${e.localName}.${(e.getAttribute('class') ?? '').trim().replace(/\\s+/g, '.')}` + (e.children.length ? '' : ` "${e.textContent.trim().slice(0, 40)}"`);
  const box = (e) => e.getBoundingClientRect();
  const walk = (root, card, clip) => {
    for (const e of root.children ?? []) {
      const css = getComputedStyle(e);
      if (css.display === 'none' || css.visibility === 'hidden') continue;
      const r = box(e);
      const isCard = e.localName === 'ha-card';
      const inCard = isCard ? r : card;
      if (inCard && !isCard && r.width && r.height && !e.closest('svg')) {
        const scrolls = clip && ['auto', 'scroll'].includes(getComputedStyle(clip).overflowX);
        const past = Math.max(r.right - inCard.right, inCard.left - r.left);
        if (past > 0.5 && !clip) out.push(`past the card by ${past.toFixed(1)}px: ${name(e)}`);
        else if (clip && !scrolls && !e.children.length && e.textContent.trim() && getComputedStyle(clip).textOverflow !== 'ellipsis') {
          const cut = r.right - box(clip).right;
          // A clickable name's highlight reaches 4px past its text, so 4px of it is nothing lost.
          if (cut > 1 && cut < r.width && !clip.matches('.fit-parts, .tag-pills') && !(e.matches('.clickable.truncate') && cut <= 4)) out.push(`cut by ${cut.toFixed(1)}px: ${name(e)} in ${name(clip)}`);
        }
      }
      if (['flex', 'inline-flex', 'grid'].includes(css.display) && !e.closest('svg')) {
        const kids = [...e.children].filter((k) => { const b = box(k); return b.width && b.height && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).position !== 'sticky'; });
        kids.forEach((k, i) => kids.slice(i + 1).forEach((o) => {
          const a = box(k), b = box(o);
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w > 1 && h > 1) out.push(`overlap ${w.toFixed(1)}x${h.toFixed(1)}: ${name(k)} and ${name(o)} in ${name(e)}`);
        }));
      }
      const clips = !isCard && css.overflowX !== 'visible' ? e : clip;
      walk(e, inCard, clips);
      if (e.shadowRoot && !e.localName.startsWith('ha-')) walk(e.shadowRoot, inCard, clips);
    }
  };
  walk(document.getElementById(id), null, null);
  return [...new Set(out)];
}"""

FOCUS = """() => {
  let e = document.activeElement;
  while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
  if (!e || e === document.body) return null;
  const css = getComputedStyle(e);
  const shows = (css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) > 0) || css.boxShadow !== 'none';
  e.dataset.reached = '1';
  return { name: `${e.localName}.${e.getAttribute('class')} "${(e.getAttribute('aria-label') ?? e.title ?? e.textContent).trim().slice(0, 40)}"`, shows, inside: !!e.getRootNode().host };
}"""
UNREACHED = """(id) => {
  const out = [];
  const walk = (root) => { for (const e of root.querySelectorAll('*')) {
    if (e.shadowRoot) walk(e.shadowRoot);
    const css = getComputedStyle(e);
    if (e.dataset.reached || !e.getBoundingClientRect().width || css.visibility === 'hidden') continue;
    const target = e.matches('.clickable, [role=button], button, a[href]');
    if (target && !e.querySelector('[data-reached]') && !e.closest('[data-reached]') && e.getAttribute('aria-disabled') !== 'true') out.push(`${e.localName}.${e.getAttribute('class')} "${e.textContent.trim().slice(0, 30)}"`);
  } };
  walk(document.getElementById(id));
  return out;
}"""


findings = 0


def report(line):
    global findings
    findings += 1
    print(line)


async def open_page(browser, theme="", scale=1):
    page = await browser.new_page(device_scale_factor=scale, viewport={"width": 1200, "height": 900})
    page.on("pageerror", lambda exc: report(f"[pageerror] {exc}"))
    await page.goto("http://localhost:8931/index.html" + (f"?theme={theme}" if theme else ""))
    await page.wait_for_function("window.__renderDone === true")
    return page


async def mount(page, cards, width):
    ids = {}
    for i, (label, (tag, config)) in enumerate(cards.items()):
        ids[label] = f"x{i}"
        await page.evaluate("([tag, config, width]) => window.__mount(tag, config, width)", [tag, {**config, "__id": f"x{i}"}, width])
    await page.wait_for_timeout(500)
    await page.evaluate(REFRESH)
    await page.wait_for_timeout(500)
    return ids


async def show(page, name, selector="#stage"):
    if not SHOW:
        return
    shot = Image.open(io.BytesIO(await page.locator(selector).screenshot())).convert("RGB")
    data = io.BytesIO()
    shot.save(data, "WEBP", quality=60)
    print(f"PICTURE {name}.webp {base64.b64encode(data.getvalue()).decode()}")


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        everything = {**CARDS, "overview": ("dockhand-overview-card", {**OVERVIEW, **ONE, "environment_mode": "full"})}

        print("== layout: every option, long names, German")
        for width, large in ((260, False), (320, False), (420, False), (900, False), (320, True), (420, True)):
            page = await open_page(browser)
            await page.evaluate(LONG_NAMES)
            await page.evaluate(LANGUAGE, "de")
            if large:
                await page.evaluate(LARGE_TEXT)
            for label, slot in (await mount(page, everything, width)).items():
                for finding in await page.evaluate(LAYOUT, slot):
                    report(f"{width}px{' 200% text' if large else ''} | {label} | {finding}")
            if width == 260 or (large and width == 320):
                await page.evaluate("() => Object.assign(document.getElementById('cards').style, {display: 'grid', gridTemplateColumns: 'repeat(5, max-content)', gap: '16px', alignItems: 'start'})")
                await page.evaluate("() => { document.body.style.background = 'var(--primary-background-color)'; }")
                await page.set_viewport_size({"width": 2000, "height": 1200})
                await show(page, f"{width}{'-large' if large else ''}")
            await page.close()

        print("== keyboard")
        for label, (tag, config) in CARDS.items():
            page = await open_page(browser)
            slot = (await mount(page, {label: (tag, config)}, 420))[label]
            stops, hidden = 0, []
            for _ in range(300):
                await page.keyboard.press("Tab")
                at = await page.evaluate(FOCUS)
                if not at or not at["inside"]:
                    break
                stops += 1
                if not at["shows"]:
                    hidden.append(at["name"])
            print(f"{label}: {stops} stops")
            for name in hidden:
                report(f"{label} | focus not shown: {name}")
            for name in await page.evaluate(UNREACHED, slot):
                report(f"{label} | not reached: {name}")
            if label == "containers chips":
                chip = page.locator(f"#{slot} .chip").first
                await chip.focus()
                await page.keyboard.press("Shift+F10")
                await page.wait_for_timeout(200)
                opened = await page.locator(f"#{slot} .chip-details").count()
                await page.keyboard.press("Escape")
                await page.wait_for_timeout(200)
                left = await page.locator(f"#{slot} .chip-details").count()
                if (opened, left) != (1, 0):
                    report(f"{label} | details: Shift+F10 opens {opened} (1 expected), Escape leaves {left} (0 expected)")
            await page.close()

        print("== axe, narrow and wide")
        for theme in ("dark", "light"):
            for width in (280, 900):
                page = await open_page(browser, "light" if theme == "light" else "")
                await page.evaluate("() => { document.body.style.background = 'var(--primary-background-color)'; }")
                await page.add_script_tag(path=os.path.join(HERE, "node_modules/axe-core/axe.min.js"))
                for label, slot in (await mount(page, everything, width)).items():
                    for v in await a11y.run(page, slot):
                        nodes = [n for n in v["nodes"] if not a11y.from_shim(n) and not a11y.uses_ha_theme_color(v["id"], n)]
                        for n in nodes:
                            report(f"{theme} {width}px | {label} | {v['id']}: {n['html']} | {(n['summary'] or '').strip()[:200]}")
                await page.close()

        print("== forced colors, reduced motion")
        page = await open_page(browser)
        await page.emulate_media(forced_colors="active", reduced_motion="reduce")
        few = {k: CARDS[k] for k in ("environment full", "vulnerability one", "containers", "containers chips", "container")}
        await mount(page, few, 420)
        await page.evaluate("() => Object.assign(document.getElementById('cards').style, {display: 'grid', gridTemplateColumns: 'repeat(3, max-content)', gap: '16px', alignItems: 'start'})")
        await page.set_viewport_size({"width": 1500, "height": 1200})
        await show(page, "forced-colors")
        await browser.close()
        print(f"== {findings} finding(s)")
    sys.exit(1 if findings else 0)


if __name__ == "__main__":
    asyncio.run(main())
