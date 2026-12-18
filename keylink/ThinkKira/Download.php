<?php
/* KeyLink-Karte „Download“: PC-Programm und Android-App aus dem neuesten Release von Kirakodo/ThinkKira. */
require_once __DIR__ . '/_tk.php';
$p = htmlspecialchars(tk_app_proxy(), ENT_QUOTES);
?>
<div class="tk-app" id="tk-app-download" data-proxy="<?= $p ?>">
	<h2><i class="fas fa-download"></i> ThinkKira herunterladen</h2>
	<p class="text-muted">Ein Programm für ThinkKira M5, SX und GAT: installieren, updaten, konfigurieren, Designer und Karten.
		Neueste Version <strong data-tk="version">…</strong></p>
	<div class="row g-3">
		<div class="col-md-6"><div class="border rounded p-3 h-100">
			<h3 class="h5"><i class="fab fa-windows"></i> Windows</h3>
			<p class="small text-muted">USB und Bluetooth. Firmware installieren geht nur am PC.</p>
			<div class="d-flex flex-wrap gap-2" data-tk="win"></div>
		</div></div>
		<div class="col-md-6"><div class="border rounded p-3 h-100">
			<h3 class="h5"><i class="fab fa-android"></i> Android</h3>
			<p class="small text-muted">Per Bluetooth konfigurieren, Karten und Nachrichten. Updates per WLAN am Gerät.</p>
			<div class="d-flex flex-wrap gap-2" data-tk="android"></div>
		</div></div>
	</div>
	<p class="small text-muted mt-3 mb-0" data-tk="leer" hidden>Noch keine Version veröffentlicht. Schau bald wieder vorbei.</p>
</div>
<script>
(() => {
	const box = document.getElementById('tk-app-download');
	const proxy = box.dataset.proxy;
	const knopf = (name, text) => {
		const a = document.createElement('a');
		a.className = 'btn btn-primary';
		a.href = proxy + '?datei=' + encodeURIComponent(name);
		a.textContent = text;
		return a;
	};
	fetch(proxy + '?info=1').then(r => r.json()).then(info => {
		const v = box.querySelector('[data-tk=version]');
		if (!info || !info.dateien || !info.dateien.length) {
			v.textContent = '–';
			box.querySelector('[data-tk=leer]').hidden = false;
			return;
		}
		v.textContent = info.version;
		for (const n of info.dateien) {
			if (n.endsWith('.apk')) box.querySelector('[data-tk=android]').append(knopf(n, 'App (APK)'));
			else if (n.endsWith('.exe')) box.querySelector('[data-tk=win]').append(knopf(n, /portable/.test(n) ? 'Ohne Installation' : 'Installer'));
		}
	}).catch(() => { box.querySelector('[data-tk=version]').textContent = 'nicht erreichbar'; });
})();
</script>
