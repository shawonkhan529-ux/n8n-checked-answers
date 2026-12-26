# n8n: check an AI model's answer before you use it

Four small [n8n](https://n8n.io) workflows that sort support messages with a language model, check every answer, and send the unclear ones to a person. All messages are made up. A stand-in model is included, so you can try it without an API key.

Tested in n8n 2.50.20 with Postgres 16.

## What is in it

- `workflows/1-check-one-message.json`: one message in, one checked answer out. The prompt, the model name and all checks are here.
- `workflows/2-sort-messages.json`: receives messages, claims each one once, calls workflow 1 and asks a person in Slack when needed.
- `workflows/3-regression-test.json`: runs 30 messages through workflow 1 and stops with a list if any answer changed.
- `workflows/4-find-stuck-messages.json`: reports messages that were started but never finished.
- `test-set.json`: the 30 test messages, with the answer a person would give. Workflow 3 holds a copy.
- `schema.sql`: the one table it needs.
- `stand-in-model.mjs`: a fake model for testing. A few keyword rules, nothing clever.

## Set it up

1. Create the table: `psql "$DATABASE_URL" -f schema.sql`
2. Import the four workflows. From the command line their ids stay the same:

   ```bash
   n8n import:workflow --separate --input=workflows
   ```

   If you import them in the editor instead, open **Check one message** in workflows 2 and 3 and choose workflow 1 again.
3. Add three credentials and choose them in the nodes: your model, your Postgres database and your Slack app.
4. In workflows 2 and 4, replace `YOUR_CHANNEL_ID`. In workflow 2, also replace `U_FIRST_APPROVER` with the people who may approve.
5. In your Slack app, turn on **Interactivity** with the Request URL `https://<your-n8n>/webhook-waiting-slack`, and put the app's signing secret in the Slack credential.
6. Publish workflow 1 first, then 2 and 4. A workflow that was just published can need a few seconds.

## Try it without a key

You need Node.js 20 or newer. Start the stand-in model:

```bash
node stand-in-model.mjs
```

In n8n, create an OpenAI credential with any text as the key and `http://127.0.0.1:9911/v1` as the **Base URL**. Then run workflow 3. It should say 30 of 30.

To break something on purpose, send a message with a mark in it to workflow 2:

```bash
curl -X POST http://localhost:5678/webhook/support-message \
  -H 'content-type: application/json' \
  -d '{"id": "test-1", "message": "My invoice is wrong. [refunds]"}'
```

| Mark | What the stand-in does |
| --- | --- |
| `[refunds]` | returns a category that isn't on the list |
| `[number]` | returns a number as the summary |
| `[blank]` | returns a summary of spaces |
| `[long]` | returns 300 letters |
| `[prose]` | returns a sentence instead of JSON |
| `[429 once]` | rate limit first, then a good answer |
| `[401]`, `[429]`, `[500]` | that error every time |

Send the same `id` twice and the second one is ignored.

## Change the prompt safely

1. Change the prompt in workflow 1, raise `promptVersion` in the **Versions** node, and save. Don't publish yet.
2. Run workflow 3 in the editor. It uses the saved draft, while live messages still use the published version.
3. If it stops, it names every message whose answer changed. If it reaches **Safe to use**, publish.

Replace the 30 messages with real ones of your own, without names. Add every message that ever went wrong. With a real model, run the set more than once, because the same message can get a different answer.

## Good to know

- **States:** `started`, `waiting`, `done`, `no_answer` (nobody answered within a day), `not_asked` (Slack didn't accept the card) and `reported` (workflow 4 told a person).
- **Approve and Decline both end in `done`.** Put your own queue there. The answer is in `data.approved`, the person in `data.responder`.
- **Stuck messages are reported, not repeated.** After a restart, the same one can be reported twice.
- **Max Retries needs a recent n8n.** In 2.35.7 the option on the model node did nothing in my test. In 2.50.20 it retried 429, 500 and 503, and gave up at once on 400, 401 and 404.
- **When the schema refuses an answer,** n8n doesn't pass on the raw text. Open the execution with the number on the card to read it.
- **The stand-in only tests the workflow.** It says nothing about how well a real model sorts your messages.

The idea of testing a prompt against past messages came from a comment by Youngchan Kim on [the article about this workflow](https://dev.to/sawon_akhonnisho_39cb825/how-to-check-an-ai-models-answer-in-n8n-before-you-use-it-4c62).

Made by [Shawon](https://portfolio.sawon.tech), with help from AI. MIT license.
