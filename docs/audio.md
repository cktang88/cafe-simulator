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

Four looping recordings supply the closed room, the occupied shop, nearby conversations and typing. The layers respond to seating, conversations, active calls, laptops, house rules, surfaces and station. Step into the kitchen or stockroom and the front room sounds more distant. The mix eases between levels to prevent a jump each time someone sits down. Music and room levels are separate controls.

Thirteen short cues cover entry, handoff, packing, plates, grinding, tamping, extracting, pouring, steaming, sifting, whisking, blending and ice. Playback uses short decoded buffers with gain envelopes. Music and ambient audio use streaming media elements. A blocked autoplay request is retried on a user gesture. Hiding the tab or muting stops the mix.

## Reproduction

The exported files ship with the build. `tools/masterSound.py` documents trimming, loop seams, limiting and encoding for original WAV sources. It takes a directory of source recordings as the first argument and an optional list of track stems. Python, NumPy and FFmpeg are needed only for mastering. Browser playback is in [audio.ts](../src/audio.ts) and [soundscape.ts](../src/soundscape.ts). Run `node tools/audio.mjs` to exercise the mix, mute, unlock, gain settings, hidden-tab behavior, and character activity in Chromium.
