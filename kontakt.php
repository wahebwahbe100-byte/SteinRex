<?php
declare(strict_types=1);
// Optionaler Versand für die bestehende SteinRex-Domain. PHP 8.1+.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, string $state): void {
    http_response_code($status);
    echo json_encode(['status' => $state]);
    exit;
}
$host = strtolower($_SERVER['HTTP_HOST'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($host, ['steinrex-galabau.de', 'www.steinrex-galabau.de'], true) ||
    !function_exists('mail')) {
    reply(503, 'unavailable');
}
if ($method === 'GET') {
    reply(200, 'ready');
}
if ($method !== 'POST') {
    header('Allow: GET, POST');
    reply(405, 'method');
}
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== 'https://' . $host ||
    strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
    reply(403, 'origin');
}
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16000) {
    reply(413, 'size');
}
$raw = file_get_contents('php://input', false, null, 0, 16001);
if (!is_string($raw) || strlen($raw) > 16000) reply(400, 'invalid');
$fields = json_decode($raw, true, 5);
if (!is_array($fields) || ($fields['website'] ?? '') !== '') reply(400, 'invalid');
function inputField(array $fields, string $key, int $len, bool $optional=false): string {
    $value = $fields[$key] ?? '';
    if (!is_string($value)) reply(422, 'invalid');
    $value = trim($value);
    if ((!$optional && $value === '') || strlen($value) > $len || str_contains($value, "\0") ||
       ($key !== 'message' && preg_match('/[\r\n]/', $value))) reply(422, 'invalid');
    return $value;
}
$name = inputField($fields, 'name', 320);
$place = inputField($fields, 'place', 320);
$email = inputField($fields, 'email', 254);
$phone = inputField($fields, 'phone', 160, true);
$message = inputField($fields, 'message', 4000);
$service = inputField($fields, 'service', 100);
$reference = inputField($fields, 'reference', 300, true);
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !in_array($service, [
    'Allgemeine Anfrage', 'Pflasterarbeiten', 'Terrassenbau', 'Zaunbau', 'Wege & Treppen',
    'Baggerarbeiten', 'Entwässerung', 'Abbrucharbeiten', 'Grünpflege', 'Grünschnitt', 'Ortstermin'
], true)) reply(422, 'invalid');

// Begrenztes Zeitfenster. Nur Zähler und temporäre Hashwerte, keine Nachrichten.
$dir = sys_get_temp_dir();
$path = $dir . '/sr-' . substr(hash('sha256', __FILE__), 0, 20) . '.json';
umask(0077);
$fp = @fopen($path, 'c+');
if (!$fp || !flock($fp, LOCK_EX)) reply(503, 'unavailable');
$now = time();
$log = json_decode(stream_get_contents($fp), true);
if (!is_array($log)) $log = [];
$log = array_values(array_filter($log, static fn($e) => is_array($e) && ($e[0] ?? 0) > time() - 900));
$id = hash('sha256', __FILE__ . ($_SERVER['REMOTE_ADDR'] ?? ''));
if (count($log) >= 45 || count(array_filter($log, static fn($e) => ($e[1] ?? '') === $id)) >= 4) {
    fclose($fp);
    reply(429, 'rate');
}
$log[] = [$now, $id];
rewind($fp);
if (!ftruncate($fp, 0) || !fwrite($fp, json_encode($log))) reply(503, 'unavailable');
fclose($fp);
$recipient = 'info@steinrex-galabau.de';
$body = "Name: $name\nE-Mail: $email\nProjektort: $place\nLeistung: $service\n";
if ($phone !== '') $body .= "Telefon: $phone\n";
if ($reference !== '') $body .= "Referenz: $reference\n";
$body .= "\n$message\n";
$headers = [
    'From' => "SteinRex Website <$recipient>",
    'Reply-To' => $email,
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/plain; charset=UTF-8',
    'Content-Transfer-Encoding' => 'base64'
];
if (!@mail($recipient, 'Neue Projektanfrage | SteinRex GaLaBau', chunk_split(base64_encode($body)), $headers)) {
    reply(503, 'unavailable');
}
reply(200, 'sent');
