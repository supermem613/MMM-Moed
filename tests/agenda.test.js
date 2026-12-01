const assert = require("assert");

global.Module = {
  register: function (name, moduleDefinition) {
    global.moedModule = moduleDefinition;
  }
};

global.moment = require("../../../vendor/node_modules/moment/moment.js");

require("../MMM-Moed.js");

// Freeze "now" at Monday 2026-11-30 20:38 local time, the date of the reported bug.
const NOW = global.moment("2026-11-30T20:38:00").valueOf();
global.moment.now = function () {
  return NOW;
};

const moduleInstance = Object.assign(
  { config: Object.assign({}, global.moedModule.defaults) },
  global.moedModule
);

/**
 * Creates an agenda item for a timed event at a local date and time.
 *
 * @param {string} title Event title.
 * @param {string} localStart Local ISO date-time.
 * @returns {object} Agenda item.
 */
function createTimedItem(title, localStart) {
  const start = global.moment(localStart);
  return moduleInstance.createAgendaItem(
    {
      title: title,
      startDate: start.valueOf(),
      endDate: start.clone().add(30, "minutes").valueOf(),
      fullDayEvent: false
    },
    {},
    global.moment(),
    global.moment().add(45, "days"),
    {}
  );
}

/**
 * Returns the agenda bucket for a local date.
 *
 * @param {string} localStart Local ISO date-time.
 * @returns {string} Bucket name.
 */
function bucketFor(localStart) {
  return moduleInstance.getBucket({
    startMs: global.moment(localStart).valueOf()
  });
}

// "This week" ends on Shabbat. Sunday starts next week.
assert.strictEqual(bucketFor("2026-12-04T16:10:00"), "week");
assert.strictEqual(bucketFor("2026-12-05T17:13:00"), "week");
assert.strictEqual(bucketFor("2026-12-06T16:51:00"), "later");

// On Shabbat, Sunday is "Tomorrow" and the following Monday is "Later".
const SHABBAT = global.moment("2026-12-05T12:00:00").valueOf();
global.moment.now = function () {
  return SHABBAT;
};
assert.strictEqual(bucketFor("2026-12-06T16:51:00"), "tomorrow");
assert.strictEqual(bucketFor("2026-12-07T16:51:00"), "later");
global.moment.now = function () {
  return NOW;
};

// Timed rows today and tomorrow keep the time on the left.
const tonight = createTimedItem("Meeting", "2026-11-30T22:00:00");
assert.strictEqual(tonight.when, "10:00 PM");
assert.strictEqual(tonight.meta, "");

// Timed rows this week show the weekday on the left and the time below the title.
const candle1 = createTimedItem("Chanukah: 1 Candle", "2026-12-04T16:10:00");
assert.strictEqual(candle1.when, "Fri");
assert.strictEqual(candle1.meta, "4:10 PM");

// Timed rows later show the date on the left and weekday plus time below the title.
const candle4 = createTimedItem("Chanukah: 4 Candles", "2026-12-07T16:51:00");
assert.strictEqual(candle4.when, "Dec 7");
assert.strictEqual(candle4.meta, "Mon 4:51 PM");

/**
 * Creates and collapses full-day agenda items for consecutive local dates.
 *
 * @param {string} title Event title.
 * @param {string[]} localDates Local ISO dates.
 * @returns {object[]} Collapsed agenda items.
 */
function collapseFullDays(title, localDates) {
  const items = localDates.map(function (localDate) {
    const start = global.moment(localDate);
    return moduleInstance.createAgendaItem(
      {
        title: title,
        startDate: start.valueOf(),
        endDate: start.clone().add(1, "day").valueOf(),
        fullDayEvent: true
      },
      {},
      global.moment(),
      global.moment().add(45, "days"),
      {}
    );
  });
  return moduleInstance.collapseConsecutiveItems(items);
}

// Ranges show a weekday range and the day count.
const roshChodesh = collapseFullDays("Rosh Chodesh Teves", [
  "2026-12-10",
  "2026-12-11"
]);
assert.strictEqual(roshChodesh.length, 1);
assert.strictEqual(roshChodesh[0].when, "Dec 10–11");
assert.strictEqual(roshChodesh[0].meta, "Thu–Fri (2 days)");

// For ranges of 7 days or more, the day count removes the repeated-weekday ambiguity.
const pesach = collapseFullDays("Pesach I", [
  "2026-12-01",
  "2026-12-02",
  "2026-12-03",
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
  "2026-12-07",
  "2026-12-08"
]);
assert.strictEqual(pesach.length, 1);
assert.strictEqual(pesach[0].meta, "Tue–Tue (8 days)");

// Yahrzeits follow the same week boundary.
const sundayYahrzeit = moduleInstance.getYahrzeitLifecycle(
  global.moment("2026-12-05T16:30:00"),
  global.moment("2026-12-06T16:30:00"),
  global.moment("2026-12-06T00:00:00"),
  global.moment()
);
assert.strictEqual(sundayYahrzeit.bucket, "later");
assert.strictEqual(sundayYahrzeit.when, "Dec 6");

console.log("MMM-Moed agenda tests passed");
