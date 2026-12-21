/*
  SubSit alerts. Paste this whole file into a new Google Apps Script project.

  1. Change SECRET below to any word you like. Use the same word in SubSit.
  2. Project Settings > set the time zone to (GMT+01:00) Africa/Lagos.
  3. Run the function  setup  once and accept the permissions.
  4. Deploy > New deployment > type: Web app.
     Execute as: Me.  Who has access: Anyone.  Copy the Web app URL (ends in /exec).
  5. In SubSit, tap the bell, paste the URL, your secret word, email,
     WhatsApp number and CallMeBot key, then tap Save and Send test.

  Every morning at about 8 AM the script checks for payments due tomorrow.
*/
const SECRET = "CHANGE_ME";
const TZ = "Africa/Lagos";
const PROPS = PropertiesService.getScriptProperties();

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "dailyCheck") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("dailyCheck").timeBased().everyDays(1).atHour(8).create();
  MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch("https://api.callmebot.com", { muteHttpExceptions: true });
}

function doGet() { return out("SubSit alerts are running"); }

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.secret !== SECRET) return out("denied");
    save(d);
    if (d.action === "test") {
      send(d, "SubSit test: your alerts are working. Netflix, ₦5,500, is an example of what a reminder looks like.");
      return out("test sent");
    }
    return out("saved");
  } catch (err) {
    return out("error");
  }
}

function out(t) { return ContentService.createTextOutput(t); }

function save(d) {
  PROPS.setProperty("data", JSON.stringify({
    email: d.email || "", whatsapp: d.whatsapp || "", apikey: d.apikey || "",
    enabled: d.enabled !== false, subs: d.subs || []
  }));
}

function ymd(date) { return Utilities.formatDate(date, TZ, "yyyy-MM-dd"); }

function advance(s) {
  var p = s.next.split("-"), y = +p[0], m = +p[1] - 1, a = s.day || +p[2];
  if (s.cycle === "yearly") { y++; } else { m++; if (m > 11) { m = 0; y++; } }
  var last = new Date(y, m + 1, 0).getDate();
  var day = Math.min(a, last);
  s.next = y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + day).slice(-2);
}

function naira(n) { return "₦" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

function dailyCheck() {
  var raw = PROPS.getProperty("data");
  if (!raw) return;
  var d = JSON.parse(raw);
  if (!d.enabled) return;
  var today = ymd(new Date());
  var tomorrow = ymd(new Date(Date.now() + 86400000));
  var due = [];
  d.subs.forEach(function (s) {
    var guard = 0;
    while (s.next < today && guard < 600) { advance(s); guard++; }
    if (s.next === tomorrow) due.push(s);
  });
  PROPS.setProperty("data", JSON.stringify(d));
  if (!due.length) return;
  var lines = due.map(function (s) { return s.name + ", " + naira(s.price) + " (" + s.cycle + ")"; });
  var total = due.reduce(function (a, s) { return a + s.price; }, 0);
  var msg = "SubSit reminder: due tomorrow\n" + lines.join("\n") + (due.length > 1 ? "\nTotal: " + naira(total) : "");
  send(d, msg);
}

function send(d, msg) {
  if (d.email) {
    try { MailApp.sendEmail(d.email, "SubSit: payment due tomorrow", msg); } catch (e) {}
  }
  if (d.whatsapp && d.apikey) {
    try {
      UrlFetchApp.fetch("https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent("+" + d.whatsapp) +
        "&text=" + encodeURIComponent(msg) + "&apikey=" + encodeURIComponent(d.apikey), { muteHttpExceptions: true });
    } catch (e) {}
  }
}
