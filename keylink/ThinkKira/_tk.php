<?php
/* Gemeinsame Hilfe für die ThinkKira-Karten (Datei mit _ = keine eigene Karte). Kein Selbst-Update. */
if (!function_exists('tk_app_proxy')) {
	function tk_app_proxy()
	{
		return '/_scripts/php/keylink/thinkkira-app/download.php';
	}
}
