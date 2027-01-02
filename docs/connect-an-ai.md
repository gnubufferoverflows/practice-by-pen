# Connect an AI for the feedback

The page knows nothing about a certain AI. For every check it makes one request: a text (the question, the solution, the notes of the course, the rules for good feedback) and one to five PNG pictures of the handwriting. The answer is plain text in a fixed form. So every model that can read pictures is possible, and the only question is how the request gets there.

```
python pen.py connect             shows all ways, and which programs and keys are already on this computer
python pen.py connect WAY ...     chooses one
python pen.py test-ai             sends two handwritten lines and judges the answer
```

The choice is saved in `settings.local.json`, which git ignores. There is no key in this file.

## Which way?

1. **The student already uses an agent with a sign-in on this computer** (Codex, Claude Code, Antigravity, Gemini CLI): take this program. There is no key to buy, and every check counts for the limits of their plan.
2. **The student has an API key**, or wants the fastest feedback: take the service. Every check costs a little money.
3. **Nothing may leave the computer:** take a model on the computer itself. It needs a strong graphics card, and reading handwriting is hard for small models. Let `test-ai` decide.
4. **None of these:** `connect chat`. You, the agent in the chat, read the pages and answer.

Model names in this repository are examples from December 2026. Look up which current model of the service reads pictures well. Reading handwriting is the hard part here, so a strong model is worth more than a fast one.

## A program with its own sign-in

| Way | What is called |
|---|---|
| `connect codex` | `codex exec --image picture-1.png,... --sandbox read-only --skip-git-repo-check --ephemeral -` |
| `connect claude` | `claude -p --tools Read --no-session-persistence --strict-mcp-config --output-format text` |
| `connect antigravity` | `agy -p "Read the file request.md ..."` |
| `connect gemini-cli` | `gemini -p "Read the file request.md ..."` |

- `--model NAME` chooses another model than the usual one of the program.
- Each request runs in a new temporary folder that holds only this request, and the folder is deleted afterwards. The program needs to read files there, nothing else.
- The student has to be signed in to the program. If `test-ai` says `wrong_key`, they start the program once in a terminal of their own and sign in there.
- If you run in a sandbox without a network, the program you start from there has no network either. Let the student run `python pen.py test-ai` and `python pen.py serve --open` in a terminal of their own.
- These programs need several seconds to start. That is normal.

**Any other program** that takes a prompt and pictures:

```
python pen.py connect command --name "My agent" --command myagent ask --file {each picture} -
```

`--command` comes last. The prompt goes to the input of the program, and the answer is what it prints. `{each picture}` stands for the names of the pictures, `{pictures}` for the same names with commas, `{model}` for the model. If none of the two for pictures is there, the prompt itself tells the program to open the files. With `--prompt-file` the prompt is a file, `request.md`, and the command itself has to say that it must be read.

## A service with a key

```
python pen.py connect openai --model NAME
python pen.py key                 the student does this, in a terminal of their own
python pen.py test-ai
```

`openai`, `gemini`, `openrouter`, `mistral`, `xai`, `qwen` and `service --url ...` use the interface of OpenAI (`POST /chat/completions` with pictures as data URLs). `anthropic` uses the interface of Anthropic (`POST /messages`).

- **Never let the student send a key into the chat.** `pen.py key` asks for it without showing it and keeps it in `~/.practice-by-pen/keys.json`, for this one address only. The page never gets it.
- If a key is already in the usual environment variable (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` ...), it is used, and `pen.py key` is not needed. `--key-env NAME` names another variable. `--key-command "COMMAND"` takes the key from a password manager.
- `anthropic` works without a key, too, if the student signs in with the command line of Anthropic: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. Then: `python pen.py connect anthropic --key-command "ant auth print-credentials --access-token"`.
- With `anthropic`, another model of this service answers if the first one declines a request for safety reasons (`fallbacks` in the request; `"fallback": false` in `settings.local.json` turns it off). The prepared model needs an account that keeps requests for 30 days. If an organization does not allow this, choose another model.
- More options of `connect`: `--pictures 5` (how many pictures one request may have), `--parallel 2` (how many requests at the same time), `--timeout 300`, `--effort low` (only `anthropic`), `--no-auto` (feedback only when the student asks for it).
- Other parameters that a service needs can be added by hand in `settings.local.json`: `"extra": {"temperature": 0}` goes into every request.

## A model on this computer

```
ollama pull qwen3-vl:8b
python pen.py connect ollama --model qwen3-vl:8b
python pen.py test-ai
```

LM Studio works the same way (`connect lmstudio --model NAME`), and so does every other server with the interface of OpenAI (`connect service --url http://localhost:PORT/v1 --model NAME`). If the test says that the model misreads the lines, take a larger one. If the computer is too slow, `--no-auto` keeps it from working all the time.

## You, the agent in the chat

```
python pen.py connect chat
python pen.py serve --open        in the background, or started by the student
python pen.py wait                waits for the first request
```

The page then sends nothing by itself. When the student presses **Check now** or **You read it wrong**, or writes a question with the violet pen, `wait` ends and tells you where the request is: a text and pictures. Read the text, look at every picture, write the reply into the file that it names, exactly in the form that the request asks for, and run `python pen.py answer ID`. This sends the reply and waits for the next request.

- After 8 minutes without a request `wait` ends. Run it again as long as the student works. `--minutes 1.5` makes it shorter, if your commands may not run that long.
- The student sees "Nobody answers in the chat now" when nobody waits.
- This works only as long as your chat is open and going on. For practice on other days connect one of the other ways.

## When it does not work

`test-ai` and the window of `serve` name a code:

| Code | Meaning, and what helps |
|---|---|
| `wrong_key` | The key or the sign-in is not accepted. `pen.py key`, or sign in to the program again. |
| `no_model` | The service does not know this model name, or the account may not use it. |
| `no_images` | The model cannot read pictures. |
| `usage_limit` | The credit or the limit of the plan is used up. |
| `rate_limited` | Too many requests in a short time. `--parallel 1`, or `--no-auto`. |
| `timeout` | Too slow. Choose a faster model, or a larger `--timeout`. |
| `offline` | No connection. In a sandbox: is the network allowed? |
| `refused` | The model did not want to answer this question. Other models may do it. |
| `unavailable` | The program was not found, or it did not start. |
| `service` | Something else. The message of the service is printed behind it. |

`python pen.py serve --keep FOLDER` keeps every request with its pictures and its answer in a folder. With this you can see what the AI got and what it said. Delete the folder afterwards.

If the feedback is right in general but wrong for this course (other notation, too strict, too long), change the notes in `course.md`. They go along with every request, and a reload of the page is enough.
