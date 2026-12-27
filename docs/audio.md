# Music, conversation and café sounds

The six original instrumentals, ambient layers and short effects in `public/audio/` were created for this game with the Sound audio tool. No external music service, copyrighted song, or remote audio stream is required. The game uses text for individual guest dialogue. Indistinct group conversation supplies the background.

| Song | File | Duration |
| --- | --- | ---: |
| First light | morning.mp3 | 2m 00s |
| Apricot preserves | apricot.mp3 | 2m 31s |
| Ipanema windows | noon.mp3 | 1m 52s |
| The window seat | rain.mp3 | 2m 24s |
| Last table | dusk.mp3 | 1m 48s |
| Keys in the lock | quiet.mp3 | 2m 13s |

## Listening from the counter or a table

Six looping recordings supply quiet room tone, dishes and distant voices, nearby conversations, laptop keys, a phone caller and rain on glass. One takeout customer hears an otherwise quiet room. People chatting, taking calls or working on laptops bring their own layers into the mix. Table requests, shop finishes and house rules affect which sounds carry. A phone used for messaging stays silent.

Walking or turning changes the balance between the left and right channels. The mixer uses actual chair positions, including rotated furniture, and the camera’s horizontal direction. Each activity uses one stream regardless of guest count. The nearest active tables have more influence on its position. The kitchen and stockroom filter and soften sounds from the front. The entrance bell follows the moving hinge, so a group holding the door open only rings once. When the entrance is unavailable, the bell follows new tickets.

Guests walking to a chair stay quiet until seated. Visible callers and groups follow the gestures that drive the characters’ conversations and pauses for sips. Individual dialogue remains in text. The voices are indistinct ambience, without scripted speech or phoneme matching. For held poses, reduced motion or guests outside the drawing budget, the mix follows their simulated activity. Pausing softens the room. Muting and hiding the tab stop playback.

## Service

Twenty short recordings cover the entrance, counter and table service, packaging, plates, grinding, tamping, espresso extraction, pouring, steaming, sifting, whisking, blending and ice. A to-go drink has a lid and a paper cup landing on the counter. Dine-in drinks have ceramic sounds. The lid, cup and saucer each have two different takes. Small speed changes vary repeated impacts independently of the simulation’s random sequence. Water and plate sounds at tables follow a successful action, including the guest accepting a pastry.

Web Audio decodes and caches short effects. Music and long ambient layers stream. Café sounds and music have separate controls. The game retries blocked playback on a user gesture. Without Web Audio, music and ambient streams still work on browsers that support HTML audio. Short effects and stereo positioning require Web Audio.

## Reproduction and checks

The exported MP3 files ship with the build. [masterSound.py](../tools/masterSound.py) records trimming, gain adjustments, loop crossfades, stereo correction and encoding from the original Sound WAV files. Pass a private source directory as the first argument and optionally the output names without file extensions. Python, NumPy and FFmpeg are only needed for mastering.

Playback lives in [audio.ts](../src/audio.ts), [soundscape.ts](../src/soundscape.ts) and [acoustics.ts](../src/acoustics.ts). Run these checks from the repository root. The two Chromium scripts accept a `CHROME` path and require no WebGL renderer.

| Check | Coverage |
| --- | --- |
| `node --import tsx --test src/acoustics.test.ts src/prepActions.test.ts` | Seating, house rules, listener angle, distance, room changes and prep choices |
| `node tools/audio.mjs` | Real browser streams, live animated caller, door timing, interruptions, reduced motion, touch start, mute, hidden tab and fallback |
| `node --import tsx tools/audio-service.mjs` | Quick prep, both handoff methods, water, accepted and declined pastry offers through the game controls |

## Calling the pass

The 208 first names and seven surname initials in `public/audio/counter/` are original spoken takes made with Sound. The game only calls names from the fictional café roster. Speech is high-pass filtered and levelled, with short room reflections. The recordings use fourteen mono 24 kHz MP3 files. Timing offsets in `src/callIndex.ts` keep each call separate. The player can turn **Call pickup names** off in Settings independently of house music and other café sounds.

At normal and double speed, an owner or staff handoff cues a call from the pickup counter. Multiple finished checks share one voice queue. Repeating a call uses **Call again** or **R**. Staff can finish a handoff directly. An owner ticket already collected is skipped if another name is still being called. Four-times speed leaves speech to the player. Switching off sound or leaving the tab cancels outstanding calls.

Run `node --import tsx tools/pickup-voices.mjs` for roster coverage, audio decoding, non-overlapping playback, cancellation and mute. Run `node --import tsx tools/audio-service.mjs` for live till, cup, bag, plate and table interactions.
