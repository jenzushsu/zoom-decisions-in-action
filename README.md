# Decisions in Action

**Route. See. React. Act.**

Four interactive demos that show how an app can turn text and images into actions using the [Zoom Decisions API](https://developers.zoom.us/docs/ai-services/decisions/). The app uses vanilla JavaScript and Node.js, with no dependencies to install.

![Animated walkthrough showing a message routed to Billing, a banana classified as Ripe, a companion smiling, and shapes moving into bins](docs/decisions-in-action.gif)

## Run locally

Requires Node.js 22.18 or newer and a [Zoom AI Services API key with Decisions access](https://developers.zoom.us/docs/ai-services/auth/).

1. Copy `.env.example` to `.env`.
2. Set `ZOOM_DECISIONS_API_KEY` in `.env` to your own key.
3. Run `npm start` and open `http://<HOST>:<PORT>`, replacing `<HOST>` and `<PORT>` with the values in your `.env` file.

The optional server settings in `.env` control where Node.js listens.

| Setting | What it controls |
| --- | --- |
| `HOST` | The address the server listens on. The value in `.env.example` keeps access on the machine running the app. |
| `PORT` | The HTTP port. If it is already in use, set a different port in `.env` and restart the server. |
| `WALKTHROUGH_ENABLED` | Set to `true` to start the guided tour automatically when you open the app. Defaults to `false`. |

The key stays in the server process. Keep `.env` out of source control.

## Try the demos

| Demo | Sample | Result |
| --- | --- | --- |
| Route | Click **Billing question**, then **Route message** | Routes the message to the Billing inbox. |
| See | Click **Banana**, then **Inspect fruit** | Classifies the photo. You can supply an image, text, or both. |
| React | Click **Good news**, then **Show reaction** | The companion changes its expression. |
| Act | Click **Assign bins**, then **Sort objects** | Circles move to bin A and other shapes move to bin B. |

These screenshots show the local app with example results.

### Route · Smart Inbox

![A duplicate subscription charge lands in the Billing inbox](docs/route.png)

### See · Fruit Inspector

![The sample banana photo is selected and the fruit preview reads Ripe](docs/see.png)

### React · Expressive Companion

![The companion smiles in response to “I got the job!”](docs/react.png)

### Act · Smart Sorter

![Two circles sorted into Bin A and the remaining shapes sorted into Bin B](docs/act.png)

Open **Zoom request and response** below each demo to inspect the request and the result the app uses. The inspector summarizes image bytes and shows the measured time for the server to send the request and receive Zoom's complete response.

The microphone option uses browser speech recognition where supported and requires permission.

## Zoom Decisions API

The Node server sends the input and one or more questions to `POST /v2/aiservices/decisions/decide`. Route, See, and React each ask one question. Act asks one question per object so each shape gets its own bin assignment.

| Field | Type | How the demos use it |
| --- | --- | --- |
| `input` | String or array of message objects | Supplies the text, image, or both. Image requests use `input_image` and can also include an `input_text` part. |
| `enable_image_input` | Boolean | Set to `true` when the request includes an image. |
| `questions` | Array of objects | Defines the decisions Zoom should make about the input. |
| `questions[].type` | String | Each demo uses `choice` to select one of the supplied options. |
| `questions[].name` | String | Identifies the question so the app can match it to its answer. Route uses `inbox`. |
| `questions[].instructions` | String | Tells Zoom how to evaluate the input. Route asks which team should handle the message. |
| `questions[].choices` | Array of objects | Lists allowed values and optional descriptions. Route offers `Sales`, `Support`, and `Billing`. |
| `model` | Optional string | The app omits this field, so Zoom uses Standard (`zoom-decisions`). The Pro model is `zoom-decisions-pro`. |

[Zoom Decisions overview](https://developers.zoom.us/docs/ai-services/decisions/) · [Request and response reference](https://developers.zoom.us/docs/ai-services/decisions/fast-mode/) · [API authentication](https://developers.zoom.us/docs/ai-services/auth/)

## Test

Run `npm test`. The tests use local fixtures and require no credentials.

## License

[MIT](LICENSE). The bundled Driver.js files retain their [upstream MIT license](dist/driver-1.14.0-license.txt).
