// INDEX bridge: lets INDEX read your Google Drive without signing in every hour.
// It hands out a READ-ONLY Drive key, and only to someone who knows KEY.
// Change KEY to your own secret (at least 12 characters), then type the same text into INDEX.
const KEY = 'CHANGE-ME-to-a-long-secret';

function doGet(e) {
  const given = (e && e.parameter && e.parameter.key) || '';
  const ok = KEY.length >= 12 && KEY !== 'CHANGE-ME-to-a-long-secret' && given === KEY;
  const body = ok ? { token: ScriptApp.getOAuthToken() } : { error: 'bad-key' };
  return ContentService.createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
