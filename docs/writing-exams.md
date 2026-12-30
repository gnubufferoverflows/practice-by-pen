# Writing good practice exams

The format is in [exam-format.md](exam-format.md). This page is about the content, for any subject.

## What a good practice exam does

- It feels like the real one: length, tone, order, how much help the text gives, how the points are shared.
- Someone who can do it can also do the real one, because it needs the same skills and not only the same topics.
- Its solutions teach. The student often reads the solution first and works backwards. That is a good way to learn, so a solution has to show where every step comes from.

## From the material to the types of questions

A type is what the student has to do, not the topic. "Compare two sources", "complete a table of forms", "derive a formula and use it", "find the mistake in the code", "name the parts of a drawing" are types. The same type appears with other content in other years.

Go through all past exams and exercises and sort them this way. In the plan, count how often each type appears and how many points it brings. If there is no past exam, the exercise sheets show the types, and the slides show what the teacher spends time on. Say to the student that you have guessed the form.

## Subjects

| Subject | Useful in the format | Take care |
|---|---|---|
| Mathematics, physics, engineering | open parts with 6 to 14 lines, `grid`; figures for forces, circuits, graphs; `#### Answer` with the result and its unit | Choose numbers that work without a calculator, if none is allowed. Compute everything twice. Say in `Marking` whether a correct step after a wrong number still gets its points. |
| Chemistry | `\ce{...}` for equations; structures as figures; a drawing of a structure as the answer | Describe a structure in words (names, positions, bonds), because a small drawing is easy to misread. |
| Biology, medicine | figures with letters or numbers at the parts; "explain why" with cause and effect; cases | Take figures from the material. Do not draw an organ from memory. For medicine keep to the values and guidelines of the course. |
| Languages | blanks with the word in brackets; short texts with questions; translation; free writing on `lines` | State in `course.md` which mistakes count (accents, endings, word order). Listening is not possible. For Chinese or Japanese characters `grid` helps. |
| History, literature, philosophy | a source as a quotation, a poem as a `verse` block, a picture as a figure; essays with `2 pages, lines` | Several answers are good. Write in `Marking` what an answer must contain and which other positions are fine. Quote old or short texts exactly, and name the source. |
| Law, business, social science | a case in the text of the question, then parts; tables; graphs to draw in | Name the law or model of the course in `course.md`, with its version. Put the case into the question once, not into every part. |
| Economics, statistics | graphs in which the student draws; tables with numbers; "what is wrong with this sentence?" | Give the tables of values that the real exam gives, as a figure or a table. |
| Computer science | code blocks; "what does it print?"; trace tables; short functions by hand on `grid`; trees and automata as figures | Run every program. Say whether small mistakes in the syntax cost points. |
| Music, art | `staff` paper; sheet music and pictures as figures, a whole page with `{width=page}` | Describe pictures without giving the answer away. |

## Figures from the material

Many questions live from their figure. Take it over like this:

1. Look at the page as a picture and decide which part of it the question needs: the drawing with its labels, without the number of the question, the text around it, or notes that somebody has written on it.
2. Cut it out at 200 dpi or more (`pen.py figure ... --box ...`), and look at the result.
3. If one figure serves several questions, put it into the text of the question, above its first part, so that it is printed once.
4. If the student must label it, and the labels are printed in the original: draw it again without them, or cover them. In the figure for the solution they are there.
5. Colours: the pen is blue or black, corrections are red and green. A figure in pale colours leaves the writing readable.
6. A table is better as a Markdown table, and a formula better as LaTeX, than as a picture of it: it is sharp, and the AI reads it without mistakes.

For a new question with a new figure draw an SVG. Work out the coordinates of graphs with code instead of guessing them, and look at the result on the page. If a figure shows data, the text and the figure must agree in every number.

## Solutions, hints, marking

A solution for "Why does the price rise?":

- **Too short:** "Supply shifts left, so P rises."
- **Good:** "The frost destroys part of the harvest, so the sellers can offer less at every price. In the graph this moves the whole supply curve to the left. At the old price the buyers now want more than there is, and they outbid each other until the price has risen so far that both amounts are equal again."

A hint points at the next step: "Which curve belongs to the farmers?" It does not say the result: "The price rises."

Marking notes say what the points are for: "2 points for the shift of the supply curve with its reason, 1 point for the higher price, 1 point for the smaller amount. A shift of the demand curve is the typical mistake." They also name what else is right.

## Choice questions

- One clearly best answer, or say in the text that several can be right.
- Wrong options come from real misunderstandings, not from nonsense. The solution says for each one why it is wrong.
- All options have about the same length and form. The right one is not always B, and not always the longest.
- If the real exam takes away points for wrong answers, write this at the top of the exam and in `course.md`.
- Many small questions belong together as parts of a few questions: `## Question 1: Anatomy (20 points)` with 1.1 to 1.20.

## Before you hand it over

- Each exam is as hard as the real one, from the first to the last. The last one can be the real past paper.
- Every type of the plan is there. No question appears twice in the set with the same idea and only other numbers. ([Versions](exam-format.md#versions-of-an-exam) are the exception: they are made to be that.)
- You have solved every question yourself, without looking at the solution, and got the same result.
- Names of people in the questions are invented.
