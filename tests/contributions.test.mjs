import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCalendar } from '../scripts/github-source.mjs';
import { calendarRange } from '../src/lib/contributions.mjs';
import snapshot from '../src/data/github.json' with {type:'json'};

test('calendar associates tooltip counts by cell ID and orders the days by date', () => {
  const rows = Array.from({length:366}, (_, i) => {
    const date = new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10);
    return '<td id="day'+i+'" data-date="'+date+'" data-level="'+(i===59?4:0)+'"></td>' +
      '<tool-tip for="day'+i+'">'+(i===59?'1 contribution':'No contributions')+' on '+date+'.</tool-tip>';
  }).reverse().join('');
  const result = parseCalendar('<h2>1 contribution in 2024</h2>' + rows, 2024);
  assert.equal(result.counts[59],1);
  assert.equal(result.levels[59],'4');
  assert.throws(() => parseCalendar('<h2>2 contributions</h2>'+rows,2024), /Incomplete/);
  assert.throws(() => parseCalendar('<h2>0 contributions</h2>',2024), /Incomplete/);
});

test('range includes both endpoints and handles leap years and partial weeks', () => {
  const calendar = {year:2024, counts:Array(366).fill(1), levels:'1'.repeat(366)};
  const result = calendarRange(calendar,'2024-02-01','2024-02-29');
  assert.equal(result.total,29);
  assert.equal(result.offset,1);
  assert.equal(result.days[59].date,'2024-02-29');
  assert.equal(result.days[60].active,false);
  assert.equal(calendarRange({...calendar, year:2028},'2028-01-01','2028-12-31').weeks,54);
});

test('year totals and slices of the snapshot add up', () => {
  for (const year of snapshot.calendars) {
    assert.equal(year.levels.length,year.counts.length);
    assert.match(year.levels,/^[0-4]+$/);
    const first = calendarRange(year,year.year+'-01-01',year.year+'-06-30');
    const last = calendarRange(year,year.year+'-07-01',year.year+'-12-31');
    assert.equal(first.total+last.total,year.counts.reduce((sum,n)=>sum+n,0));
  }
});
