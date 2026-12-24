"""Echtes Home Assistant auf Port 18123 mit nachgebauten Geräten, Steuerung auf 18124."""
import asyncio, os
from unittest.mock import patch
import pytest, pytest_socket
from aiohttp import web
from homeassistant import auth
from homeassistant.setup import async_setup_component
from custom_components.thinkkira.const import DOMAIN
from .helfer_wlan import hinzu
from .helfer_usb import hinzu as hinzu_usb, ota

@pytest.fixture(autouse=True)
def disable_http_server():  # neues Home Assistant: Webserver im Test sonst abgeschaltet
    yield

async def test_server(hass, m5, sx, gat, socket_enabled):
    hass.auth = await auth.auth_manager_from_config(hass, [{"type": "homeassistant"}], [])
    prov = hass.auth.auth_providers[0]
    await prov.async_initialize()
    for n, grp in (("sven", ["system-admin"]), ("gast", ["system-users"])):
        await hass.async_add_executor_job(prov.data.add_auth, n, "test1234")
        u = await hass.auth.async_create_user(n, group_ids=grp)
        await hass.auth.async_link_user(u, await prov.async_get_or_create_credentials({"username": n}))
    # erster Benutzer ist sonst Eigentümer
    assert await async_setup_component(hass, "http", {"http": {"server_port": int(os.environ.get("HP", 18123)), "server_host": ["0.0.0.0"]}})
    for c in ("auth", "onboarding", "frontend"):
        assert await async_setup_component(hass, c, {})
    from homeassistant.components.onboarding import DOMAIN as OB
    hass.data.pop(OB, None)
    if not os.environ.get("OHNE"):
        await hinzu(hass, m5); await hinzu(hass, sx); await hinzu_usb(hass, gat)
    await hass.async_block_till_done()
    if getattr(hass.http, 'runner', None) is None: await hass.http.start()
    ende = asyncio.Event()
    async def h(r):
        w = r.path[1:]
        if w == "ende": ende.set()
        elif w == "sperren":
            for u in await hass.auth.async_get_users():
                for t in list(u.refresh_tokens.values()): hass.auth.async_remove_refresh_token(t)
        elif w == "stand":
            us = await hass.auth.async_get_users()
            es = hass.config_entries.async_entries(DOMAIN)
            return web.json_response({"tokens": sum(len(u.refresh_tokens) for u in us), "offen": [e.title for e in es if e.runtime_data.geraet.fenster_offen()], "geraete": [[e.unique_id, e.title] for e in es], "befehle": {g.name: g.befehle for g in (m5, sx, gat)}, "version": {g.name: g.version for g in (m5, sx, gat)}, "verb": [m5.verbindungen, sx.verbindungen]})
        elif w == "neu":
            m5.neueste = sx.neueste = "0.9.19"
        elif w == "gataus": gat.da = r.query["x"] != "0"
        return web.json_response({})
    app = web.Application(); app.router.add_route("*", "/{x:.*}", h)
    run = web.AppRunner(app); await run.setup(); await web.TCPSite(run, "127.0.0.1", 18124).start()
    from custom_components.thinkkira import update as up
    class R:
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def raise_for_status(self): pass
        async def read(self): return ota(bytes(range(256)) * 300)
    up.async_get_clientsession = lambda _h: type("X", (), {"get": lambda self, *a, **k: R()})()
    print("bereit", flush=True)
    await ende.wait()
    await run.cleanup()
    await hass.http.stop()
