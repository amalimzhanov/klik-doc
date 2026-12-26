// Отдельный проект Apps Script (не тот, что принимает заявки).
// 1. Настройки проекта → Свойства скрипта → EGOV_API_KEY = ваш ключ с data.egov.kz
// 2. Развернуть: Веб-приложение, запуск от своего имени, доступ «Все».
// 3. Адрес развёртывания вставить в PROXY_URL в файле bin-lookup.js
// Источник: data.egov.kz, набор gbd_ul (юридические лица; ИП в нём нет).
function doGet(e) {
  var bin = String((e.parameter && e.parameter.bin) || '').replace(/\D/g, '');
  return ContentService.createTextOutput(JSON.stringify(find_(bin)))
    .setMimeType(ContentService.MimeType.JSON);
}

function find_(bin) {
  if (bin.length !== 12) return { success: false };
  var key = PropertiesService.getScriptProperties().getProperty('EGOV_API_KEY');
  if (!key) return { error: 'no key' };
  var source = JSON.stringify({ size: 1, query: { bool: { must: [{ match: { bin: bin } }] } } });
  var res = UrlFetchApp.fetch('https://data.egov.kz/api/v4/gbd_ul/v1?apiKey=' + encodeURIComponent(key) +
    '&source=' + encodeURIComponent(source), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { error: 'server' };
  var list = JSON.parse(res.getContentText());
  var r = Array.isArray(list) ? list[0] : null;
  if (!r || String(r.bin) !== bin) return { success: false };
  return { success: true, obj: {
    name: r.nameru || r.namekz || '',
    katoAddress: r.addressru || r.addresskz || '',
    fio: r.director || '',
    okedName: r.okedru || ''
  } };
}

// Проверка из редактора: выберите test и нажмите «Выполнить», ответ смотрите в журнале.
function test() { Logger.log(JSON.stringify(find_('250840009697'))); }
