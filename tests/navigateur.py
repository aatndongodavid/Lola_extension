"""Test réel : python3 tests/navigateur.py (nécessite playwright et pandas)."""
import functools, http.server, io, json, pathlib, subprocess, sys, tempfile, threading, zipfile
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(R / "tests/pages")); H.func.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f"http://127.0.0.1:{srv.server_port}"
T = pathlib.Path(tempfile.mkdtemp())
def verif(n, ok, d=""):
    print("OK " if ok else "KO ", n, "" if ok else d)
    if not ok: verif.ko += 1
verif.ko = 0
with sync_playwright() as p:
    c = p.chromium.launch_persistent_context(str(T / "profil"), channel="chromium", headless=True, accept_downloads=True, locale="fr-FR",
        args=[f"--disable-extensions-except={R}", f"--load-extension={R}"])
    sw = c.service_workers[0] if c.service_workers else c.wait_for_event("serviceworker")
    ext = sw.url.split("/")[2]
    web = c.new_page(); web.goto(U)
    pan = c.new_page(); err = []
    pan.on("console", lambda m: err.append(m.text) if m.type == "error" else None); pan.on("pageerror", lambda e: err.append(str(e)))
    pan.set_viewport_size({"width": 380, "height": 900}); pan.goto(f"chrome-extension://{ext}/panel/panel.html"); pan.wait_for_selector("#etat:not(:empty)")
    def attendre(expr):  # la CSP de l'extension interdit wait_for_function
        for _ in range(90):
            if pan.evaluate(expr): return
            pan.wait_for_timeout(100)
        pan.screenshot(path=str(T / "echec.png")); raise SystemExit(f"Délai dépassé : {expr} | {pan.inner_text('#etat')} | {err} | {T}")
    def analyser(pg):
        pg.bring_to_front(); pan.evaluate("document.getElementById('analyser').click()")
    def telecharge(loc):
        with pan.expect_download() as d: loc.evaluate("b => b.click()")
        f = T / d.value.suggested_filename; d.value.save_as(f); return f
    analyser(web); pan.wait_for_selector("#tableaux .carte")
    cartes = pan.locator("#tableaux .carte"); verif("2 tableaux trouvés", cartes.count() == 2, cartes.count())
    csv = telecharge(cartes.nth(0).get_by_text("CSV", exact=True)).read_text("utf-8")
    attendu = 'Région,Population / 2010,Population / 2020\nLittoral,2865795,3354978.5\nLittoral,12,13.5\n"Centre & ""Sud""",,4159492\n'
    verif("CSV fidèle (fusions, notes, nombres)", csv.replace("\r", "") == attendu, csv)
    x = telecharge(cartes.nth(0).get_by_text("Excel", exact=True))
    import openpyxl; wb = openpyxl.load_workbook(x)
    verif("Excel : nombres et feuille Provenance", wb["Données"]["C2"].value == 3354978.5 and wb.sheetnames == ["Données", "Provenance"])
    f2 = telecharge(cartes.nth(1).get_by_text("Excel", exact=True)); w2 = openpyxl.load_workbook(f2)["Données"]
    verif("Excel : pas de formule injectée, 007 conservé", w2["A2"].data_type in "s" + "inlineStr" and w2["B2"].value == "007", (w2["A2"].data_type, w2["B2"].value))
    py = telecharge(cartes.nth(0).get_by_text("Pandas", exact=True))
    code = py.read_text("utf-8"); r = subprocess.run([sys.executable, "-c", code + "\nassert df.shape==(3,3) and df.iloc[0,2]==3354978.5, df"], capture_output=True, text=True); verif("Script Pandas exécutable", r.returncode == 0, r.stderr)
    re = "\n".join(l[2:] for l in code.split("depuis la source -----\n")[1].splitlines())
    r = subprocess.run([sys.executable, "-c", re + "\nassert df_source.shape[1]==3, df_source"], capture_output=True, text=True); verif("Code de réextraction exécutable (web)", r.returncode == 0, r.stderr[-600:])
    cartes.nth(0).get_by_text("Garder dans le projet").evaluate("b => b.click()"); pan.wait_for_selector("#liste .carte", state="attached")
    # vidéo
    web.bring_to_front(); web.evaluate("document.getElementById('v').muted=true; document.getElementById('v').play()")
    pan.wait_for_selector("#videos .carte", state="attached", timeout=8000); verif("Vidéo détectée à la lecture", True)
    web.wait_for_timeout(500); web.screenshot(path=str(T / "pastille.png"))
    pan.locator("#videos").get_by_text("Télécharger", exact=True).evaluate("b => b.click()")
    for _ in range(40):
        dl = sw.evaluate("chrome.downloads.search({}).then(l=>l.map(d=>[d.url,d.state,d.fileSize]))")
        if any(d[0].endswith("webm") and d[1] == "complete" for d in dl): break
        web.wait_for_timeout(200)
    verif("Vidéo téléchargée en entier", any(d[0].endswith("webm") and d[2] == (R/"tests/pages/cours.webm").stat().st_size for d in dl), dl)
    pan.locator("#videos").get_by_text("Garder la source").evaluate("b => b.click()"); attendre("document.querySelectorAll('#liste .carte').length===2")
    # fiche modèle, sur une fausse page YouTube servie localement
    def faux(route):
        u = route.request.url
        if "oembed" in u: route.fulfill(json={"title": "Vrai titre", "author_name": "Studio Kamer"})
        elif u.endswith(".webm"): route.fulfill(body=(R / "tests/pages/cours.webm").read_bytes(), content_type="video/webm")
        elif "watch" in u: route.fulfill(content_type="text/html", body='<title>(2) Vieux titre - YouTube</title><body style="margin:0;background:#00f"><video id=v muted style="width:700px;height:300px;background:#000"></video>')
        else: route.fulfill(status=404, body="")
    c.route("https://www.youtube.com/**", faux)
    yt = c.new_page(); yt.goto("https://www.youtube.com/watch?v=abc&t=4s"); yt.evaluate("async () => { v.src = URL.createObjectURL(await (await fetch('/x.webm')).blob()); await v.play(); }"); yt.wait_for_timeout(1500); analyser(yt)
    pan.wait_for_selector("text=Capturer ce plan", state="attached")
    verif("YouTube : aucun bouton Télécharger", pan.locator("#videos").get_by_text("Télécharger", exact=True).count() == 0 and pan.locator("#videos .carte").count() == 2, pan.locator("#videos").inner_text())
    for i, t in enumerate([5, 1, 3]):
        yt.evaluate("t => new Promise(r => { v.pause(); v.onseeked = r; v.currentTime = t; })", t); yt.wait_for_timeout(600)
        pan.get_by_text("Capturer ce plan").evaluate("b => b.click()"); attendre(f"document.querySelectorAll('#videos .plans li').length==={i + 1}")
    pan.locator("#videos .plans input").first.evaluate("i => { i.value = 'zoom lent'; i.dispatchEvent(new Event('change')); }"); pan.wait_for_timeout(200)
    z = zipfile.ZipFile(telecharge(pan.get_by_text("Exporter pour Claude").first)); z.extractall(T / "modele")
    b = z.read("brief.md").decode()
    verif("Fiche modèle : ZIP, ordre, notes, titre à jour", len(z.namelist()) == 5 and "1. 0:01,0 (2 s" in b and "zoom lent" in b and "Vrai titre" in b and "Studio Kamer" in b, (z.namelist(), b))
    from PIL import Image
    im = Image.open(io.BytesIO(z.read([n for n in z.namelist() if "/01" in n][0]))); coin = im.getpixel((im.width - 4, 6))
    verif("Capture recadrée sur l'image", abs(im.width / im.height - 16 / 9) < 0.03 and max(coin) > 60, (im.size, coin))
    pan.wait_for_timeout(3500); pan.screenshot(path=str(T / "modele.png"), full_page=True); pan.bring_to_front(); yt.close()
    # PDF
    pdf = c.new_page()
    pan.set_input_files("#pdf", str(R / "tests/pages/rapport.pdf")); pan.wait_for_selector("text=Tableau page 1")
    csv = telecharge(pan.locator("#tableaux .carte").first.get_by_text("CSV", exact=True)).read_text("utf-8").replace("\r", "")
    verif("PDF local", csv == "Culture,Tonnes 2019,Tonnes 2020\nCacao,280000,290000.5\nCafé robusta,22100,25400\nBanane plantain,4500000,4700250\nMaïs,,2100000\n", csv)
    pan.screenshot(path=str(T / "pdf.png"))
    try: pdf.goto(U + "/rapport.pdf")
    except Exception as e: print("   (navigation pdf)", str(e)[:80])
    if pdf.url.endswith("pdf"):
        analyser(pdf); attendre("document.querySelector('#ou').textContent!=='rapport.pdf' && document.querySelectorAll('#tableaux .carte').length===1")
        verif("PDF ouvert dans un onglet", True)
        code = telecharge(pan.locator("#tableaux .carte").first.get_by_text("Pandas", exact=True)).read_text("utf-8")
        re = "\n".join(l[2:] for l in code.split("depuis la source -----\n")[1].splitlines())
        r = subprocess.run([sys.executable, "-c", re + "\nassert len(df_source)>3"], capture_output=True, text=True); verif("Code de réextraction exécutable (PDF)", r.returncode == 0, r.stderr[-600:])
    # aperçu page web
    analyser(web); attendre("document.querySelectorAll('#tableaux .carte').length===2"); pan.bring_to_front(); pan.wait_for_timeout(300); pan.screenshot(path=str(T / "page.png"), full_page=True)
    # hors ligne
    srv.shutdown(); c.set_offline(True); pan.click("#t-biblio"); pan.fill("#cherche", "littoral"); attendre("document.querySelectorAll('#liste .carte').length===1")
    pan.click("#liste summary"); pan.wait_for_selector(".cit"); verif("Fiche et recherche hors ligne", "Mbarga, A. (2025, 1er mars)" in pan.inner_text(".cit"), pan.inner_text(".cit"))
    pan.screenshot(path=str(T / "fiche.png"), full_page=True)
    pan.fill("#cherche", ""); z = zipfile.ZipFile(telecharge(pan.locator("#zip"))); verif("Export du projet", len(z.namelist()) == 12, z.namelist())
    s = telecharge(pan.locator("#sauver"))
    pan.click("#suppr-projet"); pan.click("#dlg-ok"); pan.wait_for_selector(".vide")
    pan.set_input_files("#fichier-sauve", str(s)); attendre("document.querySelector('#projet').options.length===2"); pan.check("#partout"); attendre("document.querySelectorAll('#liste .carte').length===3 && document.querySelector('#liste').textContent.includes('3 plans')"); verif("Suppression puis restauration", True)
    pan.emulate_media(color_scheme="dark"); pan.set_viewport_size({"width": 1100, "height": 700}); pan.screenshot(path=str(T / "sombre.png"))
    verif("Aucune erreur console", not err, err)
    c.close()
print("Captures :", T); sys.exit(1 if verif.ko else 0)
