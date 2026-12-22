# Quizland demo: Telegram direct links

Existing named Mini App: `https://t.me/simple_quizz_bot/app`. Keep BotFather on its existing Pages landing. Demo test links use `startapp=ql_demo_quiz_<public-slug>`; local-only quizzes use the catalog parameter `ql_demo_catalog`.

Production builds share the named Mini App link (`https://t.me/simple_quizz_bot/app?startapp=...`) because Telegram renders the rich preview card only for that direct-link format. For staging share links to open the staging frontend, the bot owner must set the BotFather URL of both the named `/app` Mini App and the Main Mini App to the staging frontend URL (`https://staging.178.236.251.91.nip.io/quiz-land/`).

Deploy the new demo bundle and the guarded inline script in `docs/index.html` together. The script redirects only the reserved namespace to the same-origin `/quiz-land/demo/` path and preserves Telegram's fragment. It leaves all ordinary legacy launches alone. If rebuilding the legacy root, keep this script or switch the named Mini App deliberately to an approved demo landing. No API change is needed.

Run the landing test with `node client/scripts/quizland-legacy-landing.test.mjs` from the repository. Launch a real link in Telegram to sanity-check the bot short name, native bridge and shared route.
