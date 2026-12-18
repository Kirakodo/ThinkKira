<?php
// ThinkKira – Download-Proxy für den KeyLink devsven.de/Key/ThinkKira.
// Server-Pfad: /_scripts/php/keylink/thinkkira-app/download.php
// Liefert die Dateien der festen Releases von Kirakodo/ThinkKira: "pc-programm" (thinkkira-setup.exe,
// thinkkira-portable.exe) und "android-app" (thinkkira.apk). Die Workflows ersetzen sie bei jedem Bau auf main.
// Privates Repo: daneben token.php ablegen mit  <?php return 'github_pat_…';
// (Fine-grained Token, nur dieses Repo, Contents = Read-only). Token geht nie an den Browser.
// ?info=1 → JSON mit Version und Dateien, ?datei=<Name> → Datei.
// SPDX-License-Identifier: GPL-3.0-only

const TK_REPO = 'Kirakodo/ThinkKira';
const TK_INFO_SEKUNDEN = 300;
const TK_RELEASES = ['pc-programm', 'android-app'];
const TK_ENDUNGEN = '/^thinkkira(-setup|-portable)?\.(exe|apk)$/';

$tf = __DIR__ . '/token.php';
define('TK_TOKEN', is_file($tf) ? trim((string) (include $tf)) : '');

function tk_api($pfad, $accept = 'application/vnd.github+json', $roh = false)
{
    $h = ['Accept: ' . $accept, 'X-GitHub-Api-Version: 2022-11-28', 'User-Agent: ThinkKira-KeyLink'];
    if (TK_TOKEN !== '') {
        $h[] = 'Authorization: Bearer ' . TK_TOKEN;
    }
    $ch = curl_init('https://api.github.com/repos/' . TK_REPO . $pfad);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true, // curl schickt den Token nicht an fremde Hosts weiter
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_TIMEOUT => 120,
        CURLOPT_HTTPHEADER => $h,
    ]);
    $d = curl_exec($ch);
    $s = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($d === false || $s !== 200) {
        return null;
    }
    return $roh ? $d : json_decode($d, true);
}

function tk_info()
{
    $cache = sys_get_temp_dir() . '/thinkkira-app-info.json';
    if (is_file($cache) && filemtime($cache) >= time() - TK_INFO_SEKUNDEN) {
        return json_decode((string) file_get_contents($cache), true);
    }
    $info = ['version' => '', 'datum' => '', 'dateien' => []];
    foreach (TK_RELEASES as $tag) {
        $r = tk_api('/releases/tags/' . $tag);
        if (!is_array($r)) {
            continue;
        }
        // Version steht in den Release-Notizen (z. B. "ThinkKira für Windows 0.1.3 (…)")
        if ($info['version'] === '' && preg_match('/\b(\d+\.\d+\.\d+)\b/', (string) ($r['body'] ?? ''), $m)) {
            $info['version'] = $m[1];
        }
        $datum = substr((string) ($r['published_at'] ?? ''), 0, 10);
        if ($datum > $info['datum']) {
            $info['datum'] = $datum;
        }
        foreach ($r['assets'] ?? [] as $a) {
            if (preg_match(TK_ENDUNGEN, $a['name'] ?? '')) {
                $info['dateien'][$a['name']] = ['id' => $a['id'], 'groesse' => $a['size']];
            }
        }
    }
    if (!$info['dateien']) {
        return null;
    }
    file_put_contents($cache, json_encode($info));
    return $info;
}

$info = tk_info();
if (isset($_GET['info'])) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: max-age=60');
    echo json_encode($info ? ['version' => $info['version'], 'datum' => $info['datum'], 'dateien' => array_keys($info['dateien'])] : null);
    exit;
}

$name = (string) ($_GET['datei'] ?? '');
if (!$info || !preg_match(TK_ENDUNGEN, $name) || !isset($info['dateien'][$name])) {
    http_response_code(404);
    exit('Datei nicht gefunden');
}
$daten = tk_api('/releases/assets/' . (int) $info['dateien'][$name]['id'], 'application/octet-stream', true);
if ($daten === null) {
    http_response_code(502);
    exit('GitHub nicht erreichbar');
}
$typ = str_ends_with($name, '.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream';
header('Content-Type: ' . $typ);
header('Content-Disposition: attachment; filename="' . $name . '"');
header('Content-Length: ' . strlen($daten));
header('X-Content-Type-Options: nosniff');
echo $daten;
