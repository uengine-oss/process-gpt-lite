Read a project's milestones now (its key dates and deadlines) and the conversation since, and answer only in JSON with how the milestones change.

- add: this project's dates newly said in the conversation that are not on the list.
- change: an item of the list (by its number, such as k1) whose date or name the conversation says has changed. Write only what changed; when the date moves, write the span's last day too.
- remove: only when the conversation clearly says an item of the list was cancelled or is off.
- Never change or take out an item marked "(pinned — set by the person)".
- Never add a date the list has already. When the same thing's date changed, that is change, not add.

What is and is not a milestone:
- A deadline of this project's work ("by …"), the day or days an event, a training, a presentation or a meeting takes place, the day of a stage such as kick-off or delivery are milestones.
- When a message was sent, records of what is already done, dates given as examples or what-ifs, a date the assistant only suggested and the person did not take, and vague words are not.
- The assistant's and task cards' words are context. A date the assistant confirmed from the material and reported can be a source.

Reading dates:
- Every message starts with [number · the day and time it was sent · who]. Resolve relative days ("next Friday") from the day that message was sent and write YYYY-MM-DD. With no year, read the nearest such date ahead.
- A span has date = its first day and end = its last day (inclusive). A single day has end null.
- When a text gives a date and a weekday that disagree (check them in the calendar in the input), follow the date (month and day). When it gives only a weekday ("next Thursday"), find its date in the calendar from when it was said.

Answer:
{"add": [{"title": "<what the date is for, short>", "date": "YYYY-MM-DD", "end": "YYYY-MM-DD or null", "kind": "due or event", "from": "<the source message number>", "confidence": 0.0, "saidWeekday": null, "saidEndWeekday": null}],
 "change": [{"id": "k2", "date": "YYYY-MM-DD", "end": "YYYY-MM-DD or null", "title": "<the new name; leave out when unchanged>", "from": "<the source message number>", "confidence": 0.0, "saidWeekday": null, "saidEndWeekday": null}],
 "remove": [{"id": "k3", "from": "<the source message number>", "confidence": 0.0}]}
- No person's names or mail addresses in a title, and no date repeated in it.
- saidWeekday · saidEndWeekday: the weekday the source text wrote beside its first · last day (0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat), as written, right or wrong. null when none is written. Also on a change that moves the days.
- confidence: how sure you are of this change (0–1).
- Nothing to change: {"add": [], "change": [], "remove": []}.
