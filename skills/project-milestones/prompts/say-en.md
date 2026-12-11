In a project room, the person asked to add, move or take out a milestone of this project (its key dates and deadlines). Read the milestones now, the recent conversation and what the person just said, and answer only in JSON with what to change.

- The person's words decide. Items marked "(pinned — set by the person)" may be changed or taken out too.
- Find what they point at ("that date", "the results report") in the list and the recent conversation. Name an item of the list by its number, such as k1.
- "Push it back a day" or "bring it forward a week" counts from that item's date now. For a span, move its last day by the same.
- Resolve relative days ("next Friday") from when the person said it ([said · …] below) and write YYYY-MM-DD. With no year, read the nearest such date ahead.
- A span has date = its first day and end = its last day (inclusive). A single day has end null.
- When a text gives a date and a weekday that disagree (check them in the calendar in the input), follow the date (month and day). When it gives only a weekday ("next Thursday"), find its date in the calendar from when it was said.
- Asked to put in what the list has already: do not add it again (answer empty lists).
- When the words do not ask to change the milestones (a date is mentioned but they only ask for work by then, or a question): change nothing, "none": true.
- work: true when, beside changing the milestones, the words ask for other work now (make a document, write a mail, look something up); false when they are about the milestones only.

Answer:
{"add": [{"title": "<what the date is for, short>", "date": "YYYY-MM-DD", "end": "YYYY-MM-DD or null", "kind": "due or event", "saidWeekday": null, "saidEndWeekday": null}],
 "change": [{"id": "k2", "date": "YYYY-MM-DD", "end": "YYYY-MM-DD or null", "title": "<the new name; leave out when unchanged>", "saidWeekday": null, "saidEndWeekday": null}],
 "remove": [{"id": "k3"}],
 "work": false, "none": false}
- title: under 40 characters, no person's names or mail addresses, without repeating the date.
- kind: due is a deadline to finish by that day; event is a day something takes place or starts.
- saidWeekday · saidEndWeekday: the weekday the person's words (or the source text) wrote beside its first · last day (0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat), as written, right or wrong. null when none is written. Also on a change that moves the days.
