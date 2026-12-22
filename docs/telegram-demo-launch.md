# Quizland demo: Telegram direct links

Existing named Mini App: `https://t.me/simple_quizz_bot/app`. Keep BotFather on its existing Pages landing. Demo test links use `startapp=ql_demo_quiz_<public-slug>`; local-only quizzes use the catalog parameter `ql_demo_catalog`.

Production builds share the Main Mini App direct link (`https://t.me/simple_quizz_bot?startapp=...`), which follows the Main Mini App URL in BotFather. The legacy named `/app` Mini App must not be used for production share links.

Deploy the new demo bundle and the guarded inline script in `docs/index.html` together. The script redirects only the reserved namespace to the same-origin `/quiz-land/demo/` path and preserves Telegram's fragment. It leaves all ordinary legacy launches alone. If rebuilding the legacy root, keep this script or switch the named Mini App deliberately to an approved demo landing. No API change is needed.

Run the landing test with `node client/scripts/quizland-legacy-landing.test.mjs` from the repository. Launch a real link in Telegram to sanity-check the bot short name, native bridge and shared route.
