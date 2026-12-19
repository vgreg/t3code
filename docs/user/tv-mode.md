# TV mode

TV mode puts one conversation on screen with controls sized for a TV. It works in the web and desktop apps, locally or over a remote connection. You can use a keyboard and mouse or a controller mapped to keystrokes. Set up your projects, connections and favorite models in the normal layout first.

## Start and exit

Choose **Enter TV mode** in the command palette to keep working in the current thread. Open `/tv` to start at the hub. Press `F` for full screen and `Z` to hide the frame and shortcuts around the conversation. You can still switch threads in focus mode.

Press `Q` or choose **Exit TV mode** in the command palette to return to the normal layout. TV mode, display size, shortcut bindings and button labels are saved on this device.

## Map a controller

Map your controller to keyboard events. On macOS, you can copy the `t3code` entry from the [PadIO profile](./tv-mode-padio.json) into the `profiles` object in `~/.config/padio/config.json`. PadIO activates it whenever the T3 Code desktop app is in front, including in the normal layout. The profile leaves the sticks, stick clicks and Options button at their global settings. Menu opens PadIO help.

| Xbox    | PlayStation   | Action                         | Key       |
| ------- | ------------- | ------------------------------ | --------- |
| LT      | L2            | Back or leave the prompt       | `Escape`  |
| RT      | R2            | Confirm or send                | `Enter`   |
| D-pad   | D-pad         | Navigate                       | Arrows    |
| LB / RB | L1 / R1       | Previous / next thread         | `[` / `]` |
| A       | Cross         | New thread                     | `N`       |
| B       | Circle        | Focus the prompt for dictation | `I`       |
| X       | Square        | Threads                        | `Space`   |
| Y       | Triangle      | Actions                        | `X`       |
| Hold Y  | Hold Triangle | Toggle focus mode              | `Z`       |

When the prompt has focus, press the left trigger before using a letter shortcut. The right trigger sends the prompt with the default send key.

TV mode shows the Xbox labels from the PadIO profile by default. Arrows indicate the D-pad. A keyboard symbol distinguishes keyboard shortcuts such as `⌨ A` from the controller’s `A` button.

Press `K` to see the actual keyboard shortcuts. Choose an action, press `Enter`, then press the replacement key or chord. Assigning a key already in use swaps the two assignments. Default button labels follow the keys. Press the right arrow on an action to set a custom label, such as `L2` for **Back**. Clear it to restore the default for that key. **Reset** restores all default bindings and labels.

Use a function key such as `F13` or a modifier chord for a shortcut that needs to work while typing. Pick one your operating system and browser pass through to the app.

## Switch threads

Press `Space` to see active threads across projects. The list starts with requests, newly awake threads and work in progress. Use left and right to filter the list, up and down to move, then `Enter` to open a thread. Press `Space` again or `Escape` to dismiss the list without moving. From Active, one step left shows settled threads and two steps left shows snoozed threads.

| Key       | Action                                                                   |
| --------- | ------------------------------------------------------------------------ |
| `[` / `]` | Cycle through active threads in creation order                           |
| `W`       | Cycle through threads waiting for you or newly awake                     |
| `R`       | Jump to the latest outstanding notification, even after its banner fades |
| `A`       | Focus an answer or approval. Use the arrows and confirm with `Enter`     |
| `B`       | Return to the hub                                                        |

In the hub, use left and right, the bumpers or the wheel to bring a card forward. Press `RT` or `Enter` to open it. From a conversation, `LT` or `Escape` returns to its card after closing any open panels and leaving the prompt or focus mode. The hub and quick switcher show the project icon and machine name so you can tell where each thread runs.

Use up and down to change groups. Press `G` to switch between grouping by status and by project. Click a card to select it and click it again to open it. The hub respects your system’s reduced motion preference.

## Follow a subagent

When **Subagents** appears in a conversation, press D-pad Right or `→` to open the child thread. If there are several, choose one with Up or Down and press `RT` or `Enter`. You can also select **Subagents** with the mouse.

Press D-pad Left, `LT` or `Escape` to return to the parent one level at a time. Focus mode stays on as you move between them. If you're editing a prompt or looking at a preview or diff, back out of it first. Some providers let you read a subagent's work but only accept messages in the parent thread.

## Start a thread and dictate

Press `N`. Choose a connected machine with left and right, select a project with up and down, then press `Enter`. The selected machine takes precedence over automatic load balancing. The model picker opens next. Press `Escape` to keep the default.

- Press `T` to change machines on a draft when the machine picker is available. Existing threads stay on their original machine.
- Press `M` for models. The picker starts with available favorites when the provider allows it. Move left to browse providers and right to choose reasoning effort. Use `E` to go directly to effort on supported models.
- Press `I` to put the cursor at the end of the prompt. Start your dictation app, review the text it inserts and use the normal send key. Press `Escape` to leave the prompt without sending. If you bind **Prompt** to a function key or modifier chord, press it again to leave the prompt.

## Review files

Scroll to the message using up and down or the wheel. Press `Tab` to list tables, images, PDFs, audio and video in the visible conversation. Choose an item with up and down, then press `Enter`. You can also click a supported file link directly.

Use left and right to change items, up and down to scroll, and `+` or `-` to zoom documents, images and tables. Press `Enter` to play or pause media. Press `F` to fill the screen with the preview. In an expanded preview, left and right pan wide content or skip ten seconds through media. Press `Escape` to back out one level or `Tab` to return directly to the conversation. Some external PDF hosts only allow opening the original link.

## Review work and usage

Press `X` for the available actions. These defaults work outside text fields.

| Key       | Action                                                                              |
| --------- | ----------------------------------------------------------------------------------- |
| `D`       | Toggle the diff. Move between files with left and right and scroll with up and down |
| `C`       | Open Git actions to commit, push or create a pull request                           |
| `V`       | Review pull requests and access merge separately                                    |
| `L`       | Pick a snooze time or unsnooze the thread                                           |
| `S`       | Settle or reopen the thread                                                         |
| `P`       | Pin or unpin the thread                                                             |
| `U`       | Open or close Usage. Move between metrics with left and right                       |
| `Shift+U` | Hide or show the active model and its available limits in the top right             |
| `H`       | Hide or show shortcut hints                                                         |
| `+` / `-` | Adjust the interface size                                                           |

## Load TV mode in the desktop app

Build the web app from the TV mode branch using the instructions in [Custom frontends on desktop](./custom-frontends.md). Use a desktop version that matches the branch's upstream release. For a nightly, set `APP_VERSION` to the version shown in **About T3 Code** when you run `vp build`.

In the desktop app, choose **View → Use Custom Frontend…**, select the fork's `apps/web/dist` folder, and choose **Trust and Use**. TV mode is enabled by default when this build is loaded as a custom frontend. If you exit TV mode, the app remembers that choice. You can re-enter it from the command palette.

Choose **View → Restore Bundled Frontend** to switch back to the desktop app's original frontend.
