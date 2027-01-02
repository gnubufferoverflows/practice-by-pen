# Other ways: a hosted page, a sandbox, a chat without tools

The first choice is a [hosted page](#a-hosted-page-first-choice). The local server is described in [AGENTS.md](../AGENTS.md). This page also has the ways for a sandbox and for a chat without tools.

| | Who makes the exams | Where the page is | Where the work is saved | Feedback |
|---|---|---|---|---|
| [Hosted page](#a-hosted-page-first-choice), first choice | an AI that can publish one, such as Claude | a private page, for Claude on claude.ai | online, on all devices | Claude, within the student's plan |
| [One file](#one-file-from-a-sandbox) | an agent with a sandbox | an HTML file on the student's computer | in the browser | a service with the student's key |
| [Only text](#a-chat-without-tools) | a chat without tools | `app/index.html` of this repository | in the browser | a service with the student's key |
| [PDF](#feedback-without-a-connection) | any | any of these | | the student uploads a PDF to the chat |

## A hosted page (first choice)

Use this whenever your product can publish a private page. With Claude this is an artifact. The page then saves the work online, so the student can begin on the computer and go on with the tablet, and Claude gives the feedback within the limits of the student's own plan. No key is needed.

1. Write and check the course, then `python pen.py build NAME`.
2. Publish `dist/NAME.html` as `index.html` of a new artifact. It starts private.
3. Declare its capabilities: `{"db": {}, "user": {}, "sample": {"images": true}, "downloads": true, "comments": {"composer_only": true}}`. The page needs `db` and `user` to save the work, `sample` with images for the feedback, `downloads` for the PDF, and `comments` for the button **Ask in chat**. Without a capability only this one thing is missing.
4. The student opens the page and turns on the feedback. A window of claude.ai asks once whether the page may use Claude.
5. To change an exam, build again and publish a new version of the same artifact. The work stays. Never delete the artifact: the work would go with it.

To read the work, list and get the documents of the artifact's database below `data/users/ID/`: `EXAM` holds the feedback and the lines as they were read, `EXAM/ink/PART` the strokes. If the student has said that a line was read wrong, `no` in this line lists the rejected readings, and `is` is what the student has said about it. Save a document with strokes as a file, and `python pen.py ink FILE --out picture.png` draws it. Only read these documents, never write them.

**Other products.** The page is wired up for Claude artifacts only. A similar feature elsewhere can show the file from `build`, if it runs scripts, but check three things before you rely on it: is the writing still there after a reload and on another device, can the page reach an AI for the feedback, and is the page private. Without the second, the student has **Connect an AI** with their own key, if the host allows the connection. To use the storage or the model of another host, add it to `app/host.js`, where the one for Claude shows what is needed, and run `node tests/run.js`. If this does not work out, use the local server of [AGENTS.md](../AGENTS.md) and tell the student why.

## One file from a sandbox

For an agent that can run commands, but not on the student's computer.

1. Get the repository into your sandbox. If the sandbox has no internet, ask the student to upload the ZIP file from GitHub (**Code**, then **Download ZIP**) together with the material.
2. Steps 2 to 5 of [AGENTS.md](../AGENTS.md): read, plan, write, check.
3. `python pen.py build NAME` makes `dist/NAME.html`: the page with all exams and figures in one file. Give this file to the student.
4. The student saves it in a folder that stays, and opens it with a double click, on a computer, in Chrome, Edge or Firefox. The writing is saved in this browser, for this file. So they always open the same file in the same browser, and do not use a private window.
5. For feedback the student presses **Connect an AI** on the page and enters a service, a model and their own key. The page tests at once whether the model reads handwriting. The key stays in this browser. Not every service can be called from a page in the browser: OpenAI, Anthropic, OpenRouter, Mistral and xAI allow it, others may not.

**On a tablet** an HTML file from the disk does not work well: an iPad shows it without running its programs, and an Android tablet can forget the writing. There the student needs a page with an address: the local server on a computer (`--lan`), a [hosted page](#a-hosted-page-first-choice), or a web space of their own.

If you change an exam later, build again and let the student replace the file under the same name. The writing stays if the file has the same name and place and `course:` has not changed. Do not change the numbers of questions and parts.

## A chat without tools

For an AI that can only write text.

1. Read [exam-format.md](exam-format.md) and [writing-exams.md](writing-exams.md).
2. Write each exam as one text. Begin with the block at the top, and give `course`, `subject`, `level` and `language` there, because there is no `course.md`:

   ```
   ---
   title: Practice exam 1
   course: Cell Biology I
   subject: biology
   level: first year at university
   language: English
   minutes: 90
   ---
   ```

3. Give each exam to the student in a code block of its own, so that they can copy it completely. Use a fence of five backticks (`` ````` ``) around it, because an exam can contain fences itself. If your chat can make files, give them `exam-1.md`, `exam-2.md` and so on.
4. **Figures:** you cannot cut anything out of a PDF. Draw simple figures as SVG inside the exam. For all others write the usual line with a file name and tell the student which picture belongs there, for example: "heart.png: a screenshot of figure 2 on page 3". The page shows where a figure is missing and has a button to add it.
5. The student downloads the ZIP file of this repository, unpacks it and opens `app/index.html` with a double click. There they open the files, or paste the text of an exam. If somebody has put this repository on a web space, for example with GitHub Pages, the page `app/` there does the same on every device.
6. If the page finds mistakes in an exam, it lists them and has a button that copies the list. The student sends it to you, and you give them the whole corrected exam again.

Feedback works as described above: **Connect an AI**, with a key.

## Feedback without a connection

If no AI can be connected, the student can still get feedback from any chat that reads PDF files or pictures: **Options** (the three dots), **Save as PDF**, then upload the file to the chat.

You then mark it like this. Look at the pages as pictures. Compare the writing with the solution in the exam file, and count other correct ways as right. For each part say what is right, name the first mistake and why it is one, and let the student correct it. Do not write the whole solution unless they ask for it.
