# Patternly Web

The website of Patternly, [patternly.it](https://patternly.it): a mobile app for practising technical interviews and cloud certifications. Built with React and Vite; the main pages are prerendered, so their text is readable without JavaScript.

    npm ci
    npm run dev

Detailed documentation is kept in a private vault.

Zmiany w tym repozytorium może przygotować Brokk i trafiają one do głównej wersji dopiero po zielonym sprawdzeniu „verify”.

## Przypięte źródła demo

Snapshot `src/generated/demoQuestions.json` powstaje z konkretnych commitów APP (`lukaszkurczab/gcp-ace-trainer`) i CONTENT (`lukaszkurczab/patternly-content`), zapisanych w `demo-source-pins.json`. CI („verify”) pobiera dokładnie te commity, więc nowe commity aplikacji ani treści nie czerwienią kontroli. Lokalnie `scripts/check-canonical-demo.mjs` (też w `npm run build`) najpierw sprawdza, czy `../patternly` i `../patternly-content` stoją na przypiętych SHA bez zmian w śledzonych plikach, i jasno zgłasza każdą rozbieżność; o wyniku decyduje porównanie eksportera. Regeneracja (`--write`, `npm run prepare:demo`) poza pinem jest odrzucana.

Podbicie pinu (decyzja właściciela z 02.12.2026, opcja A):

1. Ustaw `../patternly` i `../patternly-content` na wybranych commitach, które są już na zdalnym repozytorium (zwykle bieżący `main`/`master`).
2. `npm run bump:demo-pins` — zapisuje te SHA w `demo-source-pins.json` i regeneruje snapshot.
3. Jeden PR = nowy pin + nowy snapshot (bez innych zmian). Musi przejść „verify”.

Snapshotu nie regeneruje się bez podbicia pinu ani po to, żeby przepchnąć kontrolę. Świadome podbicie pinu tą procedurą może przygotować także Brokk.
