# Patternly Web

Dokumentacja tego repozytorium znajduje się w [prywatnym sejfie Patternly](https://github.com/lukaszkurczab/obsidian-vaults/blob/main/Patternly/patternly-web/README.md). Lokalnie: [README sejfu](../../../Vaults/Patternly/patternly-web/README.md), [mapa dokumentacji](<../../../Vaults/Patternly/Mapa dokumentacji.md>), [plan](https://github.com/lukaszkurczab/obsidian-vaults/blob/main/Patternly/Og%C3%B3lne/docs/PATTERNLY-WORKING-PLAN.md) i [stan](https://github.com/lukaszkurczab/obsidian-vaults/blob/main/Patternly/Og%C3%B3lne/WORKING_STATE.md).

Kod, konfiguracja i wymagane dane techniczne pozostają w tym repozytorium. Polecenia uruchomienia, testów i operacji utrzymuj w sejfie. Dostęp do prywatnego repo sejfów jest wymagany do pełnego kontekstu.

Zmiany w tym repozytorium może przygotować Brokk i trafiają one do głównej wersji dopiero po zielonym sprawdzeniu „verify”.

## Przypięte źródła demo

Snapshot `src/generated/demoQuestions.json` powstaje z konkretnych commitów APP (`lukaszkurczab/gcp-ace-trainer`) i CONTENT (`lukaszkurczab/patternly-content`), zapisanych w `demo-source-pins.json`. CI („verify”) pobiera dokładnie te commity, więc nowe commity aplikacji ani treści nie czerwienią kontroli. Lokalnie `scripts/check-canonical-demo.mjs` (też w `npm run build`) najpierw sprawdza, czy `../patternly` i `../patternly-content` stoją na przypiętych SHA bez zmian w śledzonych plikach, i jasno zgłasza każdą rozbieżność; o wyniku decyduje porównanie eksportera. Regeneracja (`--write`, `npm run prepare:demo`) poza pinem jest odrzucana.

Podbicie pinu (decyzja właściciela z 02.12.2026, opcja A):

1. Ustaw `../patternly` i `../patternly-content` na wybranych commitach, które są już na zdalnym repozytorium (zwykle bieżący `main`/`master`).
2. `npm run bump:demo-pins` — zapisuje te SHA w `demo-source-pins.json` i regeneruje snapshot.
3. Jeden PR = nowy pin + nowy snapshot (bez innych zmian). Musi przejść „verify”.

Snapshotu nie regeneruje się bez podbicia pinu ani po to, żeby przepchnąć kontrolę. Świadome podbicie pinu tą procedurą może przygotować także Brokk.
