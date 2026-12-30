# The format of an exam

An exam is a text file in Markdown. The page prints it as paper with space to write. Solutions, hints and marking notes stand in the same file: the student sees a hint or a solution only after a click, and the marking notes are only for the AI that gives the feedback.

A longer example with many subjects is [examples/sampler/exams/sampler.md](../examples/sampler/exams/sampler.md).

## A small exam

`````markdown
---
title: Practice exam 1
minutes: 60
paper: lines
---

Answer all questions. Use the space below each question.

## Question 1: The heart

The figure shows a human heart, cut open.

![The heart](figures/heart.png "A heart seen from the front, cut open. A: right atrium. B: right ventricle. C: left ventricle, with the thickest wall. D: aorta."){width=55%}

### 1.1 (1 point)

Which part pumps the blood into the body?

A. A
B. B
C. C
D. D

#### Answer: C

#### Solution

C is the left ventricle. It pumps the blood into the aorta (D) and through the whole body. This needs the highest pressure, so its wall is the thickest one.

### 1.2 (4 points)

Explain why a hole in the wall between B and C is dangerous.

#### Space: 7 lines

#### Hint

On which side is the pressure higher?

#### Solution

The pressure in C is higher than in B, so blood flows through the hole from C to B. This blood goes to the lungs once more instead of into the body. ...

#### Marking

2 points for the direction of the flow with its reason, 1 point for each of two consequences.

## Question 2: Flow (5 points)

A heart pumps 70 ml with each beat and beats 65 times a minute. How many litres does it pump in one minute?

#### Space: 6 lines, grid

#### Answer: $4.55\ \text{l}$

#### Solution

$70\ \text{ml}\cdot 65=4550\ \text{ml}=4.55\ \text{l}$ in one minute.
`````

## The block at the top

`key: value`, one in each line, between two lines with `---`.

| Key | Meaning |
|---|---|
| `title` | the name of the exam |
| `version` | `B`, `C`, `D` ...: this file is the same exam with other numbers, see [Versions of an exam](#versions-of-an-exam) |
| `minutes` | how long the real exam takes; it is only printed, nothing counts down |
| `paper` | what the space for writing looks like: `blank`, `lines`, `grid`, `dots` or `staff` (for music) |
| `group` | a heading in the list of exams, for example `Past exams` |
| `conditions` | allowed aids, for example `closed book, no calculator` |
| `course`, `subject`, `level`, `language` | usually stand in `course.md` and hold for all exams of the course |
| `labels` | other printed words, for example `question=Problem, points=marks, name=Student` |

`language` decides the language of the feedback and of printed words such as "Question" and "points". The page has these words for English, German, French, Spanish, Italian, Portuguese, Dutch, Chinese, Japanese and Korean. For another language set `labels` with `question`, `points`, `point`, `minutes`, `name` and `total`.

What stands between this block and the first question is printed at the top of the exam.

## Versions of an exam

A version is the same exam with other numbers or very small changes, so that a student can do it again without knowing the answers. Give the file the same `title` (and `group`) as the first one and add `version: B`, then `C`, `D` and so on. The first file needs no such line: it is version A. Name the files after the first one, for example `exam-1.md`, `exam-1-b.md`, `exam-1-c.md`.

The page then has one entry for the exam, and a second menu beside it for the version. Each version keeps its own writing and feedback.

## Questions and parts

- A question: `## Question 1: Its name (12 points)`. The name can be left out. The points can be left out if the parts have points. Numbers go 1, 2, 3 ...
- A part: `### 1.1 (5 points)`, or `### (a) (5 points)`. A question without parts is written directly below its heading.
- The usual words of other languages work, too: `## Aufgabe 1 (12 Punkte)`, `## Pregunta 1 (12 puntos)`, `## 问题 1 (12 分)`.
- Text between the heading of a question and its first part belongs to all parts.
- A heading such as `## Section B: Essays` between two questions is printed above the next question.
- Points can have halves: `(2.5 points)`.

**What kind of question it is follows from its text:**

| Kind | How | Space |
|---|---|---|
| choice | options in lines that begin with `A.`, `B.`, `C.` ... The student circles or ticks a letter. Several right ones: `#### Answer: A, C`. | none |
| fill in | blanks of at least three `_`: `The capital is ______.` More of them make a longer blank. | a little |
| open | everything else: text, calculation, proof, code, drawing | by points |

If more text follows after the options, for example "Give a reason for your choice", the part is an open question.

## Fields

They stand below the text of a part, each as a heading with four `#`.

| Field | Meaning |
|---|---|
| `#### Answer: B` | The short answer. A choice needs it. For blanks, one answer for each blank with `;` between them: `fueron; compraron`. For the others it is a good help for the AI. |
| `#### Solution` | The full way to the answer, with reasons. Every part needs one. The student can open it at any time. |
| `#### Hint` | One idea that helps with the next step, without the answer. |
| `#### Marking` | Only for the AI: how the points are divided, which other answers are right, typical mistakes. |
| `#### Space: 8 lines` | The room for writing: `8 lines`, `6 cm`, `half a page`, `2 pages`, `small`, `medium`, `large` or `none`. A paper can follow: `10 lines, grid`. The student can add more room at any time. Without this field the page takes the points. |
| `#### Paper: grid` | Only the paper. Below a question, before its first part, it holds for all parts. |
| `#### Check: together` | Below a question, before its first part: `together` sends all its parts to the AI at once, `parts` sends each one alone. Without this field, a question with up to four parts goes as a whole, unless it has only choices and blanks. |

Field names are English. The most usual words of the other languages above are understood as well (`#### Lösung`, `#### Respuesta`).

## Text

Usual Markdown: paragraphs, `**bold**`, `*italic*`, lists, tables, `> quotations`, `` `code` ``, code blocks with ```` ``` ````. Also `<u>`, `<sub>`, `<sup>` and `<br>`. Other HTML is printed as text.

A poem or a dialogue whose lines must stay as they are:

`````markdown
```verse
Der Mond ist aufgegangen,
Die goldnen Sternlein prangen
```
`````

## Formulas

LaTeX between `$` and `$` in a line, and between `$$` and `$$` for a large one. Everything that [KaTeX](https://katex.org/docs/supported) knows works, also chemistry with `\ce{2 H2 + O2 -> 2 H2O}`. Amounts of money are no problem ("$5 and $7"), because a formula has no space directly inside its `$` signs and no digit directly behind the last one. A single `$` that must stay a sign can be written as `\$`.

Tables stand in Markdown, not in LaTeX (`tabular` does not work in a formula). For a matrix use `\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}`.

## Figures

```markdown
![Caption under the figure](figures/name.png "What the figure shows, in words, for the AI."){width=60%}
```

- The files stand in the folder `figures/` of the course: PNG, JPEG, SVG, WebP or GIF. Pictures from the web are not loaded.
- `{width=60%}` is the width as a part of the text column (471 points, about 16.6 cm). `{width=page}` prints the picture from edge to edge, for a scanned page or a form. Without a width the picture has its own size.
- The caption can be empty. The description in quotation marks is not printed. It holds all labels, numbers and connections that somebody needs who cannot see the figure, but it does not give away the answer. Use no `"` in it.
- A figure can stand in the text of a question, of a part, of an option, of a hint and of a solution.
- The student can write and draw on every figure, and the AI sees both together. For a figure to draw in, put it into the part and add `#### Space: none`.

A drawing can also stand directly in the exam. Then no other file is needed:

`````markdown
```svg "A right triangle" {width=40%}
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140">
  <title>A right triangle</title>
  <desc>The right angle is at the lower left. The lower side is 4 cm long, the left side is 3 cm. The angle at the lower right is called alpha.</desc>
  <path d="M30 110 V20 L150 110 Z" fill="none" stroke="#222" stroke-width="2"/>
  <text x="80" y="130" font-size="14" font-family="sans-serif">4 cm</text>
  ...
</svg>
```
`````

- `viewBox` gives the size. Choose the width in the exam so that the smallest text is printed with about 9 points or more: text of size 14 in a drawing 200 wide, printed 188 points wide (40%), has 13 points.
- `<title>` and `<desc>` describe the drawing for the AI. What is written behind ` ```svg ` is the caption.
- The paper is always white, so draw in black or dark colours. Leave out scripts, links and other files.

## The file course.md

```markdown
---
course: Cell Biology I
subject: biology
level: first year at university
language: English
conditions: closed book, no calculator
paper: lines
---

Notes for the AI that gives the feedback, up to about 4000 characters.

- "Pump" means the sodium-potassium pump in this course.
- Every "explain" question needs a cause and an effect. A term alone gets half of the points.
- Spelling does not count, except for the names of species.
```

These notes go to the AI with every check. The page does not show them.

## Mistakes that happen often

`python pen.py check NAME` finds most of them.

- The options of a choice have small letters. They must be `A.`, `B.`, `C.`, because `(a)` looks like a part.
- The parts are written as a list ("a) ... b) ...") instead of headings (`### (a) (3 points)`). Then the page cannot give each one its own space.
- A solution has a heading that the page does not know, for example `#### Explanation`. It would be printed as part of the question. The check shows this as "has no solution".
- The answer or its number stands in the description of a figure.
- `\` got lost in formulas, because the file was written by a script (`\frac` became `frac`, or `\t` became a tab). Write the file with a tool for files, or quote it so that `\` stays.
- The points of the parts do not add up to the points of the question.
