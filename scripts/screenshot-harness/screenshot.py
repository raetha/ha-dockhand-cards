import asyncio
import os
import sys
from playwright.async_api import async_playwright

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
LIGHT = "--light" in sys.argv

CARDS = [
    ("dockhand-environment-card", {"device_id": "env_2", "mode": "compact"}, "env-compact.png", 500, 140),
    ("dockhand-environment-card", {"device_id": "env_2", "mode": "standard"}, "env-standard.png", 500, 340),
    ("dockhand-environment-card", {"device_id": "env_1", "mode": "detailed"}, "env-detailed.png", 500, 700),
    ("dockhand-environment-card", {"device_id": "env_4", "mode": "full"}, "env-full.png", 900, 640),
    ("dockhand-vulnerability-card", {"device_id": "env_1"}, "vulnerability.png", 420, 260),
    ("dockhand-vulnerability-card", {}, "vulnerability-rollup.png", 420, 320),
    ("dockhand-stack-card", {"device_id": "stack_1_core"}, "stack.png", 420, 420),
    ("dockhand-container-card", {"device_id": "container_1_web"}, "container.png", 420, 320),
    ("dockhand-stacks-card", {"exclude_device_ids": ["env_2", "env_3", "env_4"]}, "stacks-list.png", 420, 220),
    ("dockhand-containers-card", {"exclude_device_ids": ["env_2", "env_3", "env_4"]}, "containers-list.png", 420, 320),
    ("dockhand-containers-card", {"layout": "chips", "exclude_device_ids": ["env_1", "env_3", "env_4"]}, "containers-chips.png", 420, 160),
    ("dockhand-stacks-card", {"layout": "chips", "exclude_device_ids": ["env_1", "env_3", "env_4"]}, "stacks-chips.png", 420, 120),
    # Holding a chip shows its row.
    ("dockhand-containers-card", {"layout": "chips", "exclude_device_ids": ["env_1", "env_3", "env_4"]}, "containers-chips-held.png", 420, 220, {"hold": "esphome"}),
    (
        "dockhand-containers-card",
        {"exclude_device_ids": ["env_2", "env_3", "env_4"], "visible_badges": ["vulnerabilities", "health", "updates"], "sort_by": "vulnerabilities", "group_by": "none"},
        "containers-vulnerabilities.png",
        420,
        320,
    ),
    ("dockhand-updates-card", {}, "updates.png", 420, 320),
    ("dockhand-schedules-card", {"group_by": "environment"}, "schedules.png", 420, 460),
    (
        "dockhand-overview-card",
        {
            "show_environments": True,
            "environment_mode": "compact",
            "show_stacks": True,
            "show_containers": True,
            "exclude_device_ids": ["env_3", "env_4"],
        },
        "overview.png",
        920,
        900,
        # Overview is the one card with text outside a card body (its column
        # titles), which is unreadable on a transparent PNG once the README's
        # page background doesn't match the theme. Render it on HA's own
        # dashboard background instead.
        {"backdrop": True},
    ),
]


# Dockhand dashboard pages (`window.__mountDashboard`): the strategies'
# output, in a stand-in for Home Assistant's sections view. Rendered on the
# dashboard background in both themes, at 1x since they're wide.
DASHBOARDS = [
    ("dashboard-overview.png", {}, "overview", 380),
    ("dashboard-environment.png", {}, {"env": "env_1"}, 380),
    ("dashboard-containers.png", {}, {"env": "env_1", "kind": "containers"}, 380),
]


async def _dashboards(browser, light):
    page = await browser.new_page(device_scale_factor=1, viewport={"width": 2000, "height": 1200})
    page.on("pageerror", lambda exc: print("[pageerror]", exc))
    await page.goto("http://localhost:8931/index.html" + ("?theme=light" if light else ""))
    await page.wait_for_function("window.__renderDone === true")
    for filename, settings, view, column in DASHBOARDS:
        if light:
            filename = filename.replace(".png", "-light.png")
        slot_id = filename.replace(".", "_")
        await page.evaluate("([id, s, v, c]) => window.__mountDashboard(id, s, v, c)", [slot_id, settings, view, column])
        await page.wait_for_timeout(800)
        await page.locator(f"#{slot_id}").screenshot(path=os.path.join(OUT_DIR, filename))
        print("saved", filename)
    await page.close()

    page = await _open_page(browser, light)
    filename = "dashboard-settings-light.png" if light else "dashboard-settings.png"
    slot_id = filename.replace(".", "_")
    await page.evaluate("([id]) => window.__mountDashboardEditor(id, {}, 600)", [slot_id])
    await page.wait_for_timeout(500)
    await page.locator(f"#{slot_id}").screenshot(path=os.path.join(OUT_DIR, filename))
    print("saved", filename)
    await page.close()


async def _open_page(browser, light):
    page = await browser.new_page(device_scale_factor=2)
    page.on("pageerror", lambda exc: print("[pageerror]", exc))
    url = "http://localhost:8931/index.html" + ("?theme=light" if light else "")
    await page.goto(url)
    await page.wait_for_function("window.__renderDone === true")
    return page


async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        pages = {}

        for tag, config, filename, width, height, *extra in CARDS:
            opts = extra[0] if extra else {}
            light = LIGHT
            if LIGHT:
                filename = filename.replace(".png", "-light.png")
            if light not in pages:
                pages[light] = await _open_page(browser, light)
            page = pages[light]
            slot_id = filename.replace(".", "_")
            config = dict(config)
            config["__id"] = slot_id
            await page.evaluate(
                "([tag, config]) => window.__mount(tag, config, %d)" % width,
                [tag, config],
            )
            el = page.locator(f"#{slot_id}")
            if opts.get("backdrop"):
                await el.evaluate(
                    """(e) => Object.assign(e.style, {
                        background: 'var(--primary-background-color)',
                        padding: '16px',
                        borderRadius: '12px',
                        boxSizing: 'content-box'
                    })"""
                )
            await page.wait_for_timeout(500)
            if opts.get("hold"):
                chip = el.locator(".chip", has_text=opts["hold"])
                await chip.hover()
                await page.mouse.down()
                await page.wait_for_timeout(700)
                await page.mouse.up()
                await page.mouse.move(0, 0)
                await page.wait_for_timeout(300)
            await el.screenshot(path=os.path.join(OUT_DIR, filename), omit_background=True)
            print("saved", filename)

        await _dashboards(browser, LIGHT)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
