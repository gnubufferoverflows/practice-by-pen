# Practice by pen

Practice exams for **your** course, on paper that you write on with a digital pen. An AI reads your handwriting while you work and tells you what is right, what is wrong, and why.

You give your course material to the AI agent you already use. The agent follows the instructions in this repository, makes the exams, and sets up the page for you. It works for any subject, and not only with one AI.

- [For humans](#for-humans): what it looks like, and how to start
- [For agents](#for-agents): the instructions

## For humans

### Write, and get feedback on your handwriting

![A student writes an answer about photosynthesis by hand. After a pause, the first line gets a tick, the second one is marked as wrong, and a note explains the mistake. The student corrects it, and the part is marked as right.](docs/media/write.gif)

Feedback comes when a good part of your answer is done, or when something is clearly wrong. It does not interrupt you after every word. If the agent in your own chat gives the feedback, it starts when you press **Check now**, unless you switch on **Automatic feedback**.

### Did the AI misread you? Tell it

![A student works out a mass in three lines. The AI reads 1.5 as 15 and marks the second line as wrong. The student presses "You read it wrong" and taps the line. The AI reads it again, now with the decimal point, and the answer is marked as right.](docs/media/wrong.gif)

Under the feedback, press **You read it wrong** and tap the line. The AI looks at it again, enlarged, and checks your work again. If it still cannot read the line, you can type what it says. The same button stands under the answer to a question that you wrote by hand.

### Stuck? Write your question on the paper

![A student fills in Spanish verbs, takes the violet pen, and writes "why not viví?" below the sentence. The answer appears beside the paper.](docs/media/ask.gif)

### Draw in the figures

![A student draws a second supply curve into a printed graph and marks both equilibrium points. The drawing is marked as right. Then the student adds more space for the next part.](docs/media/draw.gif)

Your exam has diagrams, photos, maps or sheet music? They are printed on the paper, you can write on them, and the AI sees them together with your work.

<sub>These are recordings of the real page. The pen is scripted and the AI's replies were prepared for the recording, so a real AI will use other words and can take longer.</sub>

### Do an exam again, with other numbers

Ask your AI for versions B, C and D of an exam: the same questions with other numbers or very small changes. You pick the version beside the exam, and each version keeps its own writing and feedback.

### How to start

1. **Collect your material:** past exams, exercises with solutions, slides, notes. Past exams help most.
2. **Open your AI agent** and give it the files. Best is an agent that can run programs on your computer, for example Codex, Claude Code, Cursor, GitHub Copilot, Antigravity or Gemini CLI.
3. **Paste this:**

   ```text
   Get the repository practice-by-pen from https://github.com/gnubufferoverflows/practice-by-pen and follow its AGENTS.md.
   Set up "practice by pen" for my course. My material is in the files I gave you.
   ```

4. The agent asks you a few things, for example when the exam is and which AI should give the feedback. Then it writes the exams and gives you the page. If your AI can publish private pages, such as Claude's artifacts, you get a link that works on your tablet. Otherwise the page runs on your computer.

**You only have a chat in the browser?** That works too, with a few more steps for you. If your chat cannot open the address, download this repository as a ZIP file (**Code**, then **Download ZIP**) and upload it together with your material.

**Want to look first?** With Python 3.9 or newer, start the example with `python pen.py serve examples/sampler --open` in the folder of this repository.

### What you need

- A computer. For the pen: a tablet, or a laptop with a pen. A mouse or a finger works for trying it out.
- Python 3.9 or newer, only if the page runs on your computer. A hosted page needs nothing installed.
- An AI for the feedback that can read pictures. This can be the plan you already have (Codex with ChatGPT, or Claude Code), an API key, or a model on your own computer. Without an AI, the hints and solutions still work.

### Good to know

- **Your things stay with you.** When the page runs on your computer, the exams, your material and your handwriting stay in the folder `courses/`. With a hosted page, the exams and your handwriting are stored privately with that service. For feedback, pictures of the page go to the AI that you chose, and the page asks you before the first one.
- **The AI can be wrong.** It can misread handwriting or make a mistake. The page shows how it read a line, so you can see when that happened, and **You read it wrong** lets it try again. The exams are written by an AI as well: if something looks odd, ask.
- **It is for practice.** Do not use it for work that is graded, unless your rules allow it.

## For agents

Read [AGENTS.md](AGENTS.md) and follow it. It takes you from the student's material to the running page.

| File | What is in it |
|---|---|
| [AGENTS.md](AGENTS.md) | The steps: read the material, plan, write, check, connect an AI, start, help later |
| [docs/exam-format.md](docs/exam-format.md) | How an exam is written: questions, parts, figures, formulas, space |
| [docs/writing-exams.md](docs/writing-exams.md) | Advice for good exams in different subjects |
| [docs/connect-an-ai.md](docs/connect-an-ai.md) | How to connect the feedback to the model that the student has |
| [docs/other-ways.md](docs/other-ways.md) | Without access to the student's computer: one file, only text, a Claude artifact, a PDF |

To work on this project itself: `node tests/run.js` runs all tests (Node 22 or newer, Python, and Edge, Chrome or Chromium), and `node tests/record.js` makes the recordings above.

## Licence

[GPL 3.0](LICENSE)
