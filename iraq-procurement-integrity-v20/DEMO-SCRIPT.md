# Demo script — Public Spending Integrity

What to click and what to say, start to finish. Lines in quote marks are meant to be spoken as they are.
Every figure below is on the screen at that moment; all of it is invented demo data. In V20 the figures
come from the database and the assistant is live, so read its answer off the screen rather than from here.

- **Full run:** about 15 minutes, then questions.
- **Short run:** about 6 minutes (the steps marked ★ only).
- **Language:** the script is in English. The button at the top right switches the whole demo to Arabic at
  any point, and every figure stays the same.

---

## The story in one breath

One contract carries the whole demo: **MRI and CT systems for six teaching hospitals, IQD 64.2 bn, due to
be signed on 15 December.** The room watches the platform find it, explain it from the numbers, read the
Arabic tender documents, look at who is behind the bidder, and answer a question about it. Then it widens
out: what a policy change would save, whether the budget will be spent, and whether paid-for work was built.

**The one sentence to leave behind:** every government contract is checked by AI before the money leaves,
and leadership sees which ones to stop, how much that protects, and whether the work was built.

## What each part proves

| They asked to see | Where it shows | Step |
|---|---|---|
| Structured data | Budget, payments, tenders and projects on one page | 2, 7, 8 |
| Fraud and risk detection | 18,420 tenders scored every night, reasons in plain words | 3, 7 |
| Unstructured data | 132 pages of Arabic tender documents read by AI; satellite images of sites | 4, 9 |
| Record matching | Companies that bid as rivals but share a signatory, phone, address or bank account | 5 |
| Generative AI | Any question in Arabic or English, answered live from the database with figures, a chart, sources and the SQL | 6 |
| What-if simulation | A price cap on tenders; four levers on the year-end forecast | 7, 8 |
| Forecasting | Share of the budget paid by 31 December, with a range | 8 |

## Before you start

1. Open the demo full screen (F11). It is built for one screen with no scrolling; check it once on the
   room's projector.
2. Start on the entrance page, in English.
3. The demo's clock is fixed at **Wednesday 9 December 2026, 10:48, Baghdad**. Say "today" for that date.
4. Check the assistant is live: open `/api/health` on the deployment. `"mode": "live-assistant"` means the
   key is set and any question is answered from the database. `"built-in-analysis"` means there is no key:
   everything else works, but the assistant only handles simple questions.
5. Ask one question on the *Assistant* page before the meeting, so you have seen an answer on that network.
6. If you get lost: the tabs along the top always work, and **Overview** is home.

---

## 1. Entrance ★ (30 seconds)

**On screen:** "Public Spending Integrity", the state emblem, one button.

> "Every year the government signs thousands of contracts. Most are fine. The few that are not are usually
> found after the money has gone. What you are about to see checks every contract before it is signed, and
> then checks that what was paid for was built."

> "This is a design demo with invented data. It shows what a ministry could build on Google Cloud."

**Click** *Enter the platform*.

## 2. Overview ★ (2 minutes)

**On screen:** "Where is public money at risk?" Five figures along the top, the map, three items picked by
the AI on the right.

Read the top row left to right. Point at each figure as you say it.

> "This is the 2026 investment budget: 28.6 trillion dinars across 12 ministries. 60 percent has been paid
> so far; the plan for today was 90."

> "These three are the ones that matter. 3.92 trillion sits in contracts the AI has flagged. 890 billion
> of that can still be stopped, because those 71 contracts are not signed yet. And 1.31 trillion has been
> paid for work that satellite images do not show on site."

Point at the panel on the right, *Needs attention today*.

> "Nobody has to go looking. Every night the AI reads the new data and puts the three things that need a
> decision at the top. The first one is due to be signed in six days."

Optional, if the room is engaged: hover the map dots, the budget dial and the projects ring. Everything on
the page answers to the mouse and most of it opens the page behind it.

**Click** the first item: *MRI and CT contract priced 42% above similar contracts*.

## 3. The contract ★ (2 minutes)

**On screen:** the contract opens as a pop-up. Risk 88, three reasons on the left, the price in the middle,
the timeline on the right.

> "MRI and CT systems for six teaching hospitals. Ministry of Health, open tender, 64.2 billion dinars,
> waiting for signature."

Point at the three columns in the middle.

> "Similar contracts in the past cost 45.2 billion for the same items. The ministry's own estimate was 52.
> The bid is 64.2. That is 42 percent above similar contracts: 19 billion more for the same purchase."

Point at the reasons on the left.

> "It is flagged for three reasons, each in plain words. The price. Only one company bid, although seven
> are registered to supply this equipment. And the specification fits one supplier."

Point at the timeline.

> "And here is how it got there. On 22 October a bidder asked to allow a 70 centimetre machine. The answer
> was no. On 2 November bids closed with one bid."

Point at the box at the bottom left.

> "The platform does not decide. It suggests a step: hold the signature and reopen that one clause, so more
> than one model can qualify. A person decides."

**Click** the *Documents · 132 pages* tab.

## 4. The documents: unstructured data ★ (2 minutes)

**On screen:** six files on the left, the facts in the middle with the Arabic clause, a comparison table on
the right.

> "Up to now this was numbers. This is the other half: the documents. 132 pages across six files, most of
> them scanned Arabic. The specification, the clarification minutes, the bid, the committee report."

> "The AI has read all of it and pulled out the facts in plain words. What is being bought, the price, who
> bid. Each fact carries its page number, so anyone can open the page and check."

Point at the Arabic text, then the table.

> "This is clause 2.4, as written. The magnet opening must be at least 71 centimetres, with a 48-channel
> coil that plugs into the table. The AI compared that with the four MRI models on the market. Only one
> model meets all five requirements. Two others miss by one centimetre."

> "And the only bidder is that model's sole distributor."

Pause. Then, slowly:

> "Notice the line at the bottom. This is a question for the committee before the contract is signed. It is
> not a finding of wrongdoing. The platform gives a reason to look, never a verdict."

Optional: click a page reference or a cell in the table to show that each one answers.

**Click** the *Bidders* tab.

## 5. Who is behind the bidder: record matching ★ (2 minutes)

**On screen:** a small network on the left, six checks on the right.

> "Third question: who is the bidder? The platform matches the company registry, tax records and bid
> documents. Different spellings, Arabic and English, same company."

> "The bidder is Lamassu. The same person signs for Lamassu and for two other companies. Two of those share
> a phone number. Between them the three have taken part in three medical-imaging tenders."

Point at the checks on the right.

> "It also shows what is clean. Not on the debarment list. No link to the evaluation committee. It reports
> both."

**Click** *Open in Suppliers* (top right of the network).

**On screen:** "Who is behind the companies that win?" Four groups along the top.

> "This is the same check across all 63,000 registered companies. It found nine connected groups. Four are
> shown here: 12 companies that bid against each other as rivals. 651 billion awarded or recommended to
> them, and 312 billion of it can still be stopped."

**Click** the first card, *Southern substations*.

> "This is the strongest one. Four companies that share a director, an address, a phone and a bank account.
> Look at the table on the right: six tenders, and they take turns. One wins, the others bid alongside it.
> The sixth, for 186 billion, is waiting for signature now."

> "Again: a connection is a reason to look, not proof of wrongdoing."

Optional, and it lands well: **type** a few letters of any company name in *Search 63,000 companies* (try
`al-`), then **click** a result.

> "And it is not only these four. Any company in the register: what it shares with other companies, and
> every tender it has bid on."

## 6. Ask the assistant ★ (2 to 3 minutes)

**Click** the *Assistant* tab.

**On screen:** "What do you want to know?" One box and four cards.

> "Everything so far was screens. A minister does not want screens. They want to ask."

**Click** the first card, or type the question yourself. Typing is the stronger moment: it shows nothing
is prepared.

Questions that work well, in either language:

- *Which flagged tenders are awaiting signature, and which is the riskiest?* (71 tenders, IQD 890 bn; the
  Basra substations tender, risk 94.)
- *ما المناقصات التي بانتظار التوقيع وأيها أخطر؟* The same question in Arabic; the answer comes back in Arabic.
- *How much higher are the MRI and CT prices in T-1162 than similar contracts?*
- *Which companies share a director or a phone with another bidder?*
- *What would a 10% price cap save on Health tenders that are not yet signed?* (IQD 25.0 bn on 70 tenders.)
- *Which projects have been paid more than what is built?* (214 projects, IQD 1.31 tn.)

**While it works**, point at the steps appearing one by one.

> "Watch what it does. It is not reciting. It decides which records it needs, queries the database, reads
> the tender documents, and only then writes."

**When the answer lands**, point at the figures, then the chart. **Click** *Table*, then back to *Chart*.

> "Sentences, the figures, a chart it drew itself, and the same numbers as a table."

**Click** *Agent reasoning* under the answer.

> "And it shows its working: every step, the sources by number, and the actual query it ran. Anyone in
> audit can run that query and get the same number. Nothing is a black box."

**Click** one of the suggested follow-ups under the answer. It answers in the same conversation and
remembers what was asked before.

Also worth one sentence: the *Ask AI* button at the top right is on every page, and inside a contract it
already knows which contract you are looking at.

The wording of a live answer changes a little each time; the figures do not, because they come from the
database. If you want the four cards to give word-for-word the same answer every time, set
`FORCE_SCENARIOS=1` on the deployment: the cards then use prepared answers and typed questions stay live.

## 7. Tenders: one contract becomes policy (2 minutes)

**Click** the *Tenders* tab.

**On screen:** "Which contracts need a second look?" Filters, five figures, three charts, the list.

> "That was one contract. This is all of them. 18,420 tenders checked this year. 1.9 million pages read by
> AI. 1,204 flagged, and 71 can still be stopped. 412 billion dinars has already been stopped or
> repriced this year."

Point at the left chart, then the middle one.

> "Why they are flagged: only one bidder is the most common reason, 402 tenders. And where the money is:
> Electricity first, with just over a trillion in flagged contracts."

**Click** the *Health* column. The list and the what-if follow: 236 tenders, IQD 540 bn. **Click** it again
to clear. The list is the whole database, not a sample: type in the search box, sort a column, scroll.

Now the what-if on the right. This is the simulation moment; slow down.

> "Now a policy question. What if no contract could be signed more than 10 percent above similar
> contracts?"

The slider is at +10%.

> "320 tenders are not yet signed and priced above similar contracts. Holding them to 10 percent saves
> 113.2 billion dinars."

**Drag** the slider to **0%**.

> "Hold every one to the price of similar contracts and it is 213.8 billion."

**Drag** to **+20%**.

> "Allow 20 percent and it is 56.9 billion. The ministry picks the rule; the platform shows what it is
> worth before anyone signs anything."

**Click** any row in the list. The pop-up is read from the database as it opens.

> "Any of the 1,204. The checks are run again as it opens: re-checked now, and what it found."

**Click** *Record this step*.

> "And the officer acts on it. Recorded with the time and the name, in the audit trail. It can be undone,
> and the record keeps both."

**Click** *Undo* so the demo is clean for the next run, then close the pop-up.

Optional: click *Can still be stopped* in the top row to show only the unsigned contracts, or sort the list
by *Value*.

## 8. Spending: forecast and what-if ★ (2 minutes)

**Click** the *Spending* tab.

**On screen:** "Will the 2026 budget be spent by 31 December?" The line chart, the what-if panel, the
ministries.

> "A different question, same data. Will the budget be spent? 60 percent is paid. The plan says 90. With
> 22 days left, the forecast is about 68 percent by year end, somewhere between 64 and 71. That leaves
> about 9.2 trillion dinars unspent."

Point at the solid line, the dotted plan line, and the forecast with its shaded range.

> "So what can leadership do in 22 days? These four levers are real decisions."

**Click** *Pay what is owed* (bottom of the what-if panel).

> "Release the payment certificates that have been waiting over 30 days, and move money to the ministries
> that are spending fastest. Year end goes from 67.8 to 71.8 percent: 1.14 trillion more paid out, and
> about a trillion less cash needed in the first half of 2027."

**Click** *Verify first*.

> "Or the careful option: hold payments until imagery confirms the work, and close the 400 stalled
> projects. Spending drops by one point, 290 billion is held back, and it is money that would have been
> paid for work nobody has seen."

**Click** *All four*.

> "Both together: 71.5 percent by year end, and 1.62 trillion less cash needed next year."

**Click** *Reset*. Optional: click a ministry on the right to redraw everything for that ministry.

## 9. Projects: was it built? ★ (2 minutes)

**Click** the *Projects* tab.

**On screen:** "Is the work actually being built?" The map by governorate, nine sample projects.

> "Last question, and the one no spreadsheet answers. The money was paid. Was the work built?"

> "4,180 active projects. 3,920 were checked from satellite images this month. 400 are stalled: no change
> on site for 90 days. And 214 have been paid ahead of what can be seen, 1.31 trillion dinars in all."

**Click** project 2: *School, 24 classrooms, Zubair*.

> "A 24-classroom school. 45 percent of the contract has been paid. A model counts what it sees in each
> image: zero of two floors framed. By value, 12 percent is built. Nothing has changed on site since
> 18 August."

**Click** *Compare with July*, or the play button under the image, to step through the six dates.

> "The gap between paid and built is 1.3 billion dinars. That is not a loss yet. It is a question, and the
> answer is a site visit."

**Click** *Request a site visit*.

> "One click, and it is recorded."

Say this before someone asks:

> "The images here are illustrations. On the real system they would be commercial satellite images at
> about 50 centimetres. Work inside a building cannot be seen from above, which is why the result is a
> visit, not a verdict."

## 10. Close ★ (1 minute)

**Click** the *Overview* tab.

> "One contract, six days from signature, 19 billion dinars above similar contracts. The platform found it,
> explained it, read the documents, showed who is behind the bidder, and answered questions about it in
> Arabic."

> "Across the year: 890 billion that can still be stopped, and 1.31 trillion to verify on site."

> "None of this is a product on a shelf. In production it is built from Google Cloud's data platform and Gemini, on the
> ministry's own records. What we suggest is a small first step: one ministry, one category of purchases,
> its real documents. Then you judge it on your own data, not on ours."

Stop talking. Let them ask.

---

## Short run (about 6 minutes)

1. Entrance: one sentence. *Enter the platform.*
2. Overview: the three figures, then click the MRI and CT item.
3. Contract: the three columns, the three reasons.
4. Documents: clause 2.4 and the table. "Only one model meets it."
5. Bidders: one signatory for three companies.
6. Assistant: type one question, wait for the answer, open *Agent reasoning*.
7. Spending: *Pay what is owed*, then *Reset*.
8. Projects: open the Zubair school.
9. Close on Overview.

---

## Questions you will get, and honest answers

**Is this real data?**
No. Every tender, company, person and figure is invented for the demo. The ministries are real names; the
numbers against them are not.

**Is this a Google product we can buy?**
No. Google sells no procurement-integrity product. It is built for the client from Google Cloud parts:
BigQuery for the data, Gemini and Document AI for the documents, a graph database for the company links,
Earth Engine and a detection model for the images, and Gemini agents for the questions and the briefings.

**Does the AI accuse people of corruption?**
No. It gives a reason to look and the evidence behind it. Every screen says so. A committee or an auditor
decides.

**How well does it read Arabic documents?**
Document AI lists Arabic print and handwriting, and Gemini works in Arabic. How accurate it is on a
ministry's own scans, stamps and handwriting has to be tested on those documents. Fields it is unsure of go
to a person.

**Where would the data sit?**
Google Cloud has no region in Iraq. There are two routes: the Doha region, with encryption keys held
outside Google, or Google Distributed Cloud running in a data centre inside Iraq, which can be fully
disconnected. Which one depends on Iraq's own rules for government data. Take this one away and confirm it
with the Google team before promising anything.

**Where do the satellite images come from?**
Free imagery at 10 metres is enough for roads and farmland. Counting floors or units needs commercial
imagery at about 50 centimetres, bought separately. The images in the demo are illustrations.

**What data does a ministry need to start?**
Tender notices, bids, awards and contracts; payments; the company registry; the project register. A first
step needs only the tenders and their documents for one category.

**How does it know what "similar contracts" cost?**
From the ministry's own past purchases: the same items, matched by description in Arabic and English and
adjusted for date and region. That benchmark is built for the client; it gets better as more contracts go
in.

**What about false alarms?**
Each flag shows its reason and its evidence, so a wrong one is quick to dismiss. The thresholds are the
ministry's to set. The price-cap slider is exactly that kind of setting.

**Can the assistant answer any question?**
Anything the data holds. It answers from the tables it has been given access to, read-only, shows the query
and the sources, and says so when the data does not hold the answer.

**Which model is answering?**
Be straight about it. In this demo the assistant runs on Claude through its API. On the proposed platform
that role is Gemini on Vertex AI; the tools, the data and the screens stay the same, and the model is one
setting.

**Is this real data?**
No. It is generated demo data: 18,420 tenders, 63,000 companies. The checks, the queries and the assistant
are real and run on it live.

**How long would it take, and what would it cost?**
Do not quote either in the room. Offer the first step and agree the scope afterwards.

**Who can see what?**
Access is by role, down to the row and column, and every query is logged.

## If something goes wrong

- **A page looks stuck:** click the *Overview* tab and carry on from there.
- **A pop-up is in the way:** the X at its top right, or the Esc key.
- **You clicked a filter by accident on Tenders:** *Reset* at the end of the filter row.
- **The what-if on Spending is in a strange state:** *Reset* at the top of the panel.
- **The assistant is slow or gives an error:** it falls back to the built-in analysis on its own. Click
  *New chat* and ask a shorter question, or carry on with the pages; nothing else depends on it.
- **A recorded step is still showing from a rehearsal:** open that tender and click *Undo*.
