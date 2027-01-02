// What the AI is told, and how its answers are read. Everything here is plain text, for any model that can read pictures.
// c: the course { course, subject, level, language, conditions, notes }; q: a question as exam.js gives it.
const Coach = (() => {
  "use strict";
  const X = typeof Exam === "undefined" ? require("./exam.js") : Exam;
  const JUDGED = { 1: "right", 0: "wrong", "-1": "open", "-2": "open", 2: "question" };
  const course = c => `the course "${c.course || "this course"}"${[c.subject, c.level].filter(Boolean).length ? ` (${[c.subject, c.level].filter(Boolean).join(", ")})` : ""}`;
  const tongue = c => c.language ? `in ${c.language}` : "in the language of the exam";
  const pts = n => `${n} point${n === 1 ? "" : "s"}`;
  const task = p => `${p.id} (${pts(p.points)}) ${[p.title, X.words(p.text)].filter(Boolean).join("\n")}`;
  const right = p => `${p.id} ${[p.answer && `Answer: ${X.words(p.answer)}`, X.words(p.solution), p.marking && `Marking: ${X.words(p.marking)}`].filter(Boolean).join("\n")}`;
  const title = q => `QUESTION ${q.n}${q.title ? ": " + q.title : ""} (${pts(q.points)})`;
  const text = q => [title(q), X.words(q.stem)].filter(Boolean).join("\n");
  const notes = c => c.notes ? `NOTES OF THIS COURSE (words, notation, how to mark)\n${X.words(c.notes)}` : "";
  const LINK = "Name a line of the student with its number in double brackets, for example: line [[3]]. The page makes a link of it.";

  // ---------------------------------------------------------------- a check of the work
  // units: [{ parts, from: the number of the first line, lines: how many, fresh: [numbers], old: [{ n, part, ok, text, anew: read it again without the old reading }], said: [{ n, no: [readings that the student has rejected], is: the student about it }], where: [sentences] }]
  // shots: [what a picture shows]; before: [{ id, say }], feedback that the student has seen; re: { n, part, close }, the line that the student has just called misread, and whether the last picture shows it alone
  function check(c, q, { units, shots, before = [], byHand, re }) {
    const parts = units.flatMap(u => u.parts), ids = parts.map(p => p.id).join(", "), kinds = new Set(parts.map(p => p.kind)), said = units.flatMap(u => u.said || []);
    const what = u => {
      const name = units.length > 1 || q.separate ? `Part ${u.parts[0].id}: ` : "";
      const from = u.from || 1;
      return `${name}${name ? "l" : "L"}${u.lines > 1 ? `ines ${from} to ${from + u.lines - 1}` : `ine ${from}`}. New or changed: ${u.fresh.length ? u.fresh.join(", ") : "none"}.${u.where.map(x => " " + x).join("")}`
        + (u.old.length ? `\nThe other lines are unchanged. Your last reading of them (it can contain errors)${u.old.some(l => l.anew) ? ". Where it is left out, read the line again as if for the first time, and write its row" : ""}:\n` + u.old.map(l => `${l.n} | ${l.part || "-"} | ${l.anew ? "- | -" : `${JUDGED[l.ok]} | ${l.text}`}`).join("\n") : "");
    };
    return [
`You mark a practice exam in ${course(c)}. One student practises alone, with a digital pen.${c.conditions ? ` The conditions of the exam: ${c.conditions}.` : ""} The pictures show the student's handwriting. ${re ? `The student has just told you that you have read line ${re.n} wrong. Read it again, and then judge the work again.` : byHand ? "The student has just asked for feedback. An answer can still be unfinished." : "The student has only paused and has not asked for feedback. You look at the work silently, and you speak only if it is worth an interruption."}`,
`${text(q)}
${parts.map(task).join("\n")}`,
`CORRECT SOLUTION (only for you)
${parts.map(right).join("\n\n")}`,
notes(c),
`PICTURES
${shots.map((s, i) => `Picture ${i + 1}: ${s}.`).join("\n")}
The handwriting is blue or black, and what is printed on the paper is paler. A red bar with a red number stands on the left of each line of handwriting. The bars and numbers do not come from the student. A number can also stand for a whole block, such as a drawing, a table or a matrix. If one sentence or formula was divided into two numbers by accident, read both together.
${units.map(what).join("\n")}${before.length ? `\n\nEARLIER FEEDBACK that the student has seen (a line that is not there any more was changed or erased)\n${before.map(x => `${x.id}: ${x.say}`).join("\n")}` : ""}`,
[`HOW TO CHECK`,
`- Read what is really written, not what should be there. Look closely at signs, numbers, units, indices, accents and endings.`,
`- Ignore what is crossed out. If a later line corrects an earlier one, the earlier line no longer counts: give it "open".`,
said.length ? `- The student has told you that you have read something wrong:
${said.map(l => `  Line ${l.n} does not say ${l.no.map(x => `"${x}"`).join(" and not ")}.${l.is ? ` The student about this line: "${l.is}".` : ""}`).join("\n")}
  Look at such a line again, letter by letter and sign by sign${re && re.close ? ` (line ${re.n} is enlarged in the last picture)` : ""}, and compare it with the same letters and signs in the other lines. Never give one of these readings again. Believe what the student has said about the line. But if the student has not said what it says, do not simply write what the solution needs. If you can see nothing else there than a reading that is not allowed, give "unclear", and say in SAY what you see there, so that the student can write it again.` : "",
re ? `- Judge line ${re.n}, and every line that depends on it, from the beginning. Your earlier feedback on part ${re.part} came from a wrong reading and is not valid any more. Do not apologise, and do not mention the old reading.` : "",
parts.length > 1 ? `- The student may mix the parts and may leave out their numbers. Decide from the content which part a line belongs to.${units.some(u => u.where.length) ? " Lines in the space under a part usually belong to this part." : ""}` : "",
`- Every correct answer counts, also if it differs from the solution above: another method, an equal form of a result (1/2 or 0.5), a synonym, another order, another good example. Work it out yourself before you call a line wrong.`,
`- "wrong" is only for a mistake in what this question tests: a false statement, a wrong step, a wrong result, a wrong word or form where the form is the task. A line that goes on correctly with a wrong result from an earlier line is "right". Use "open" for a line that is unfinished (often the last one), a heading, a plan or a note, and "unclear" for a line that you cannot read with certainty. Never guess a mistake.`,
`- Bad spelling, grammar or style is only a mistake if the question tests the language or the marking notes say so.`,
kinds.has("open") ? `- A longer text is judged as a whole: a line of it is "right" unless it says something false. A drawing (a graph, a diagram, labels or lines in a printed figure) counts for what it shows, not for how neat it is. In its row, say in a few words what is drawn and where.` : "",
`- Between the work the student can also write a question to you, for example "why is this minus?" or "how do I start?". Give such a line "question". It is answered somewhere else, so do not answer it here. It must be words that ask for something: a question mark beside a word or a formula is only a note, which is "open".`,
kinds.has("choice") ? `- In a part with options A, B, C ... the student marks a printed option (a circle, a tick or a cross at its letter) or writes the letter. Only the chosen option counts for the points. An option that is struck out is excluded, not chosen. Notes beside it are free: give them "open" and say nothing about them.` : "",
kinds.has("blank") ? `- In a part with blanks, every blank counts on its own. Give a share of the points for each right blank. Notes beside it are free, but if a blank is wrong, look there for the first mistake.` : ""].filter(Boolean).join("\n"),
byHand ? "" : [`WHEN TO SPEAK
The student wants to think alone first. Decide for each part with writing whether feedback is shown now.
"show" if at least one of these is true:${re ? `\n- It is part ${re.part}. The student is waiting for your answer there, so give it always "show".` : ""}
- The answer of the part is complete, right or wrong.
- A substantial piece of the work is done: the main step is finished, or the work so far is worth about half of the points or more.
- There is an obvious mistake that should be fixed right away: you are certain about it, the line is finished, and the next steps will build on it.
- The student has changed a line that your earlier feedback called wrong. Then say whether it is right now.
- Your earlier feedback called a line wrong, but you see now that you have read it wrong. Then say what is true.
"wait" in every other case, for example: the first lines, something that is only copied from the question, a heading or a plan, a step that has just started, a small slip in the line that is being written now. Also "wait" if the student has already seen feedback on this part and nothing important is new.
If you are not sure, choose "wait". The student can ask for feedback at any time.`,
kinds.has("choice") ? `A part with options is complete when one is chosen. Notes without a choice: "wait", unless an obvious mistake in them leads to a wrong choice.` : "",
kinds.has("blank") ? `A part with blanks is complete when every blank is filled.` : ""].filter(Boolean).join("\n"),
`REPLY
Write only the following rows, without Markdown and without any other text.
First one row for each line that is new or changed, or whose last reading is left out, in order. For another line only if your reading or your judgement of it changes:
LINE number | part | right, wrong, open, unclear or question | what is written there, with formulas as LaTeX between $ signs
Then, for each of the parts ${ids}, these three rows:
PART part | empty, working or done | points that the answer would get now (from 0 to its maximum, steps of 0.5)${byHand ? "" : " | wait or show"}
SAY feedback
HINT hint
${byHand ? "" : 'For "wait" write only the row PART, without SAY and HINT.\n'}"empty": nothing is written for this part. "working": something is still missing. "done": the answer is complete, right or wrong.

The student reads SAY and HINT. Write them ${tongue(c)}, to the student ("you"), in simple words and whole sentences, with formulas as LaTeX between $ signs, without a greeting and without praise. ${LINK}
SAY, at most three short sentences:
- With a mistake: name the line, say what exactly is wrong there, and give the reason, which means the rule, the fact or the idea behind it. Begin with the first mistake. Do not write the corrected version.
- Right and done: say that it is right, and in one sentence why the main step or idea works.
- Right, but unfinished: say what is right so far and what is still missing, but not how to do it.
- If you cannot read a line that matters: say which one.
- Empty: write only -
Never give away the final answer${kinds.has("choice") ? " or the right option. If the choice is wrong, say why this option fails" : ""}.
HINT, at most two short sentences: the one idea or question that helps with the next small step, without its result. If the part is right and done, write only -`,
`EXAMPLE of the form (another question, about physics)
LINE 1 | 9.1 | right | $m=2\\,\\text{kg}$, $a=3\\,\\text{m/s}^2$
LINE 2 | 9.1 | wrong | force $F=m+a$
PART 9.1 | working | 1${byHand ? "" : " | show"}
SAY Line [[2]]: the force is not the sum of mass and acceleration. Newton's second law multiplies them, because twice the mass needs twice the force.
HINT Which unit has the product of $\\text{kg}$ and $\\text{m/s}^2$?${byHand ? "" : "\nPART 9.2 | working | 0 | wait"}`
    ].filter(Boolean).join("\n\n");
  }

  const tidy = s => /^[-–—\s]*$/.test(s) ? "" : s.slice(0, 1200);
  const linked = s => s.replace(/\b([Ll]ines?\s+)(\d+(?:\s*(?:,|and|to|or|-|–)\s*\d+)*)/g, (m, a, b) => a + b.replace(/\d+/g, "[[$&]]"));      // "line 4" without the brackets
  function idOf(s, parts) {                             // "3a", also written as "3(a)", "(a)" or "Part 3 a"
    const flat = x => String(x).toLowerCase().replace(/^part\b/, "").replace(/[^a-z0-9.]/g, "").replace(/\.$/, ""), t = flat(s);
    const p = parts.find(p => flat(p.id) === t) || parts.find(p => p.label && flat(p.label) === t);
    return p ? p.id : "";
  }
  function parse(all, parts) {                          // the rows of the answer; an unfinished last row does no harm
    const out = { lines: [], parts: {} };
    let part = null, field = "";
    for (let row of String(all).split("\n")) {
      row = row.trim().replace(/^[`*>#\s-]+(?=(LINE|PART|SAY|HINT)\b)/, "");
      let m;
      if ((m = /^LINE\s+(\d+)\s*\|\s*([^|]*?)\s*\|\s*(right|wrong|open|unclear|question)\b[^|]*\|(.*)$/i.exec(row))) { out.lines.push({ n: +m[1], p: idOf(m[2], parts), ok: { right: 1, wrong: 0, open: -1, unclear: -2, question: 2 }[m[3].toLowerCase()], text: m[4].trim().slice(0, 600) }); field = ""; }
      else if ((m = /^PART\s+([^|]+?)\s*\|\s*(empty|working|done)\s*\|\s*([\d.,]+)(?:[^|]*\|\s*(wait|show))?/i.exec(row))) { const id = idOf(m[1], parts); field = ""; part = null; if (id) part = out.parts[id] = { s: m[2].toLowerCase(), p: parseFloat(m[3].replace(",", ".")), show: /show/i.test(m[4]), say: "", hint: "" }; }
      else if ((m = /^(SAY|HINT)\b\s*:?\s*(.*)$/.exec(row))) { field = m[1].toLowerCase(); if (part) part[field] = linked(tidy(m[2])); }
      else if (part && field && row && !/^`{3}/.test(row)) part[field] = linked(tidy(part[field] + " " + row));
    }
    return out;
  }
  const renumber = (s, moved) => (s || "").replace(/\[\[(\d+)\]\]/g, (m, n) => `[[${moved.get(+n) || n}]]`);      // earlier feedback follows its lines when their numbers change

  // ---------------------------------------------------------------- "give me a hint" without a check
  const hint = (c, q, p, own) => [
`A student practises for an exam in ${course(c)} and asks for a first hint for one part of a question.`,
`${text(q)}
${(q.separate ? [p] : q.parts).map(task).join("\n")}`,
`The hint is for part ${p.id}.
Correct solution (only for you): ${right(p)}`,
notes(c),
`What the student has written so far: ${own || "nothing"}`,
`Write the hint ${tongue(c)}: at most three short sentences in simple words, to the student ("you"). Say which idea, fact or rule this part is about and what the first small step is. Do not give any result and do not do the step. Formulas as LaTeX between $ signs, no Markdown, no greeting.`
  ].filter(Boolean).join("\n\n");

  // ---------------------------------------------------------------- an answer to a question that the student has written by hand
  // place: "part 3.1" or "question 3"; shots: [what a picture shows]; under: where the question stands, if it is not clear; here, rest: what the last check has read (no: the student has rejected this reading, is: what the student has said about it);
  // told: feedback; old: earlier questions; redo: { no: [readings], is }, the question itself was read wrong
  function question(c, q, { place, shots, under, seen, here, rest, told, old, sure, redo }) {
    const rows = list => list.map(l => `${l.n} | ${!l.no ? `${JUDGED[l.ok]} | ${l.text}` : l.is ? `unclear | the student about it: "${l.is}"` : `unclear | the student says that it is not "${l.text}"`}`).join("\n");
    return [
`You help a student who practises alone for an exam in ${course(c)}.${c.conditions ? ` The conditions of the exam: ${c.conditions}.` : ""} The student works on a practice exam with a digital pen, is stuck on something, and has written a question to you by hand on the paper.`,
`${text(q)}
${q.parts.map(task).join("\n")}`,
`CORRECT SOLUTION (${seen.length ? `the student has already opened it for ${seen.join(", ")}` : "for you, the student has not opened it"})
${q.parts.map(right).join("\n\n")}`,
notes(c),
`PICTURES
${shots.map((s, i) => `Picture ${i + 1}: ${s}.`).join("\n")}${under ? ` The question to you stands under ${under}.` : ""}
What is printed on the paper is paler than the handwriting. The question to you is violet, and a violet bar with a question mark stands on its left. Violet arrows, circles and underlines belong to the question and show what it is about. Pale violet writing is an older question. The work of the student is blue or black, and a red bar with a red number stands on the left of each line. The bars, the numbers and the question mark at the bar do not come from the student.`,
here.length ? `WHAT THE LAST CHECK HAS READ in ${place} (it can contain errors)\nnumber of the line | judgement | text\n${rows(here)}` : "",
rest.length ? `WORK ON THE OTHER PARTS (also from the last check)\n${rest.map(x => `Part ${x.id}\n${rows(x.lines)}`).join("\n")}` : "",
told.length ? `FEEDBACK that the student has seen\n${told.map(x => `${x.id}: ${x.say}`).join("\n")}` : "",
old.length ? `EARLIER QUESTIONS of the student and your answers, the newest last\n${old.map(x => `Student: ${x.q || "(not readable)"}\nYou: ${x.a}`).join("\n\n")}` : "",
redo ? `READ IT AGAIN
You have already tried to read this question, and the student says that you have read it wrong. It does not say ${redo.no.map(x => `"${x || "(nothing)"}"`).join(" and not ")}.${redo.is ? ` The student says that the question is: "${redo.is}". Believe this.` : ""} Look at it again, letter by letter and sign by sign, and do not give one of these readings again. Do not apologise.` : "",
`HOW TO ANSWER
- Read the violet question first. It can be short or informal, or only a sign beside a line ("why?", "?"). Then its place, its arrows and its circles show what it is about. It can also go on from an earlier question.
- The first sentence answers exactly what was asked. Then give the reason in small steps, and do not skip a step that a beginner could miss.
- Say in plain words what the technical terms and symbols mean that matter for this question. Where it helps, add a very small example.
- If the student asks how to start or how to go on: name the idea, say why it fits here, and give only the next small step. The student wants to do the rest alone.
- Do not give away the final answer of a part, or the right option, if the student has neither found it nor opened the solution, unless the student asks for the answer or the solution. Everything on the way to it may be explained.
- If the question or the work shows a mistake or a misunderstanding, say plainly what is wrong and what is true instead. Work it out yourself before you say that something is wrong.
- If the question is about the course in general, answer it, and then say in one sentence where it is used here.
- ${LINK}${here.length ? `
- The last check can have read a line wrong. If the student says so, or if the picture clearly shows something else than the reading above, go by the picture, say in the answer what the line really says, and add the row AGAIN at the end. The line is then checked again.` : ""}
- Write ${tongue(c)}, or in the language of the question if it is another one, to the student ("you"), in simple words and short sentences, at most about 130 words. No greeting, no praise, no headings, no Markdown.
- Write formulas as LaTeX between $ signs, also single symbols. A formula that needs room stands alone between $$ signs.`,
`REPLY
${sure ? "Write" : `If the question clearly breaks off in the middle of a sentence, the student is probably still writing. Then reply only with the word WAIT. A short question, such as "why?", is complete.\nOtherwise write`} exactly this and no other text:
ASKED the question as you read it, in one line
ANSWER your answer; every step or paragraph is a line of its own${here.length ? `
AGAIN the number of the line that the last check has read wrong; leave this row out if there is no such line` : ""}
If you cannot read the question, write under ASKED what you can read, say under ANSWER which part you cannot read, and ask the student to write it again.`
    ].filter(Boolean).join("\n\n");
  }
  function reply(text, unfinished) {
    const all = String(text), row = /(?:^|\n)[`*#>\s]*AGAIN\b([^\n]*)/.exec(all), again = row ? +(/\d+/.exec(row[1]) || [0])[0] : 0;      // the line that the last check has read wrong; this row should be the last one
    const t = (row ? all.slice(0, row.index) + all.slice(row.index + row[0].length) : unfinished ? all.replace(/\n\s*AG?A?I?$/, "") : all).trim(), m = /^[`*#>\s]*ASKED\b[*:\s]*([^]*?)\s[`*#>\s]*ANSWER\b[*:\s]*([^]*)$/.exec(t);
    if (/^[`*"\s]*WAIT\b/.test(t) && t.length < 60) return { wait: true };
    let a = (m ? m[2] : unfinished || /^[`*#>\s]*ASKED\b/.test(t) ? "" : t).replace(/`{3}\s*$/, "").trim().slice(0, 2400);      // an answer in another form is still an answer
    a = a.replace(/\\\(\s*|\s*\\\)/g, "$").replace(/\\[[\]]/g, "$$$$").replace(/^#+ /gm, "");
    const last = X.tokens(a).at(-1);                    // a formula that is not finished yet
    if (last && last.t === "text") { const at = last.s.search(/\$\$|(?<![\\\w])\$(?=[^\s\d])/); if (at >= 0 && (unfinished || last.s.slice(at).startsWith("$$"))) a = a.slice(0, a.length - last.s.length + at); }
    a = a.replace(/\$\$[^$]+\$\$/g, f => f.replace(/\s+/g, " ")).replace(/\s*\n\s*/g, "\n").trim();      // from here on every line is a paragraph
    return { q: m ? m[1].replace(/\s+/g, " ").trim().slice(0, 400) : "", a: linked(a), again };
  }

  return { check, parse, renumber, hint, question, reply, tidy, linked, idOf, READY: "Reply with the single word: ready" };
})();
if (typeof module !== "undefined") module.exports = Coach;
