# Проверка плееров YummyAnime — 25 ноября 2026

## Выбор в интерфейсе

Релиз → плеер → озвучка → серия. Для плеера показано число озвучек, для озвучки — число серий. Возврат сохраняет выбранный плеер, озвучку и серию.

## Автоматические проверки

Проверены отдельные списки озвучек разных плееров, навигация стрелками/OK/Back, восстановление фокуса, удаление iframe при выходе и обработка сетевой ошибки. На имитированных iframe проверены точные протоколы play/pause/seek для Kodik, CVH, Aksor и VK, а также отсутствие ложных кнопок API для Alloha. Имитированный плеер не подтверждает работу настоящего видеопотока.

## Реальные проверки

Из API первых 10 релизов каталога собраны пять различных плееров. Для каждого проверен один пример в iframe нашего интерфейса в Chrome на компьютере. Проверка ограничена этой выборкой и не охватывает все релизы и озвучки. Ожидание запуска — около 26 секунд после загрузки интерфейса.

| Плеер | Результат |
| --- | --- |
| Kodik | Видео запущено через команду нашего интерфейса; получены сообщения воспроизведения, currentTime превысил 11 секунд, readyState=4, ошибки video нет. |
| Aksor | Видео загружено; currentTime превысил 6 секунд, readyState=4, ошибки video нет. В конце проверки стояло на паузе после команд управления. |
| Alloha | Проверенный пример вернул HTTP 404 и собственное сообщение об ограничении контента в регионе. Обход ограничения не выполнялся. |
| CVH | Страница iframe загрузилась (HTTP 200), но воспроизведение за время проверки не подтвердилось. Доступный протокол управления подключён, требуется дополнительная проверка запуска. |
| VK | Страница iframe загрузилась (HTTP 200), но воспроизведение за время проверки не подтвердилось. Доступный протокол управления подключён, требуется дополнительная проверка запуска. |

Физический Philips SAPHI в этой проверке не участвовал. Совместимость декодирования, звука и длительного воспроизведения на телевизоре пока не подтверждена. Реклама и ограничения источников сохраняются.

## CVH v43 — 2026-11-29

Fixed startup stopping on an early player_play event, before content starts moving. CVH now retries play for up to 60 seconds until time reaches 1 second; manual Pause cancels retries. Commands start without waiting for iframe load (which can be delayed by third-party resources).

Real Chrome check: Black Clover 2 (anime_id=61967), episode 1, seven of eight CVH voices progressed to 12–27 seconds without key presses. SHIZA Project remained at readyState=0 with a failed CDN request; source availability remains outside this client. Mock checks cover early play, delayed readiness, manual Pause, confirmed progress, retry/alternative source and five player regressions. Physical Philips SAPHI playback is not yet verified.

## CVH v44 — 2026-11-29

Physical Philips feedback: immediate black screen, no audio, startup notice after timeout. v43 did not resolve that device failure. Added a 20-second recovery: try the same episode and exact voice in another player (prefer Kodik, then Aksor). If no matching voice exists, show alternatives for that episode; if no alternatives exist, retain explicit CVH retry. Switching is announced on screen. Manual Pause, confirmed progress and Back prevent automatic switching. Six mocked recovery checks passed, including source choice, episode preservation and history/focus. This is fallback recovery, not a confirmed repair of the external CVH player on SAPHI.

## CVH v45 — 2026-12-02

По запросу пользователя CVH открывается как обычный встроенный плеер: исходный iframe URL, фокус внутри iframe, без команд Play/Pause/Seek со стороны приложения. Удалены повторные попытки, таймаут CVH и автоматическое переключение источника. VK, Kodik и Aksor сохраняют свои адаптеры. Проверены отсутствие команд и замены iframe на протяжении 100 секунд виртуального времени, нативный Enter на элементе iframe, Back с восстановлением серии и регрессии остальных четырёх плееров. Проверки выполнены в Chrome; результат на Philips не подтверждён. Собственная оболочка поставщика и её ограничения сохраняются.

## CVH v47 — 2026-12-03

Добавлен совместимый iframe по предусмотренной SDK настройке __PLAYER_FRAME_URL__. Версия CVH 2.43.70 закреплена вместе с контрольными суммами SDK, frame JS и CSS. Сборка понижает синтаксис до Chrome 84, загружает core-js до скриптов обоих окон, заменяет контейнерные CSS-единицы/запросы на эквивалентные viewport-правила для полноэкранного iframe. Исходные ограничения контента, реклама и конфигурация публичного YummyAnime embed сохранены. Видеопотоки не извлекаются и региональные ограничения не обходятся. Сборка зависит только от esbuild/core-js с lockfile, генерируемые vendor-файлы публикуются workflow.

Проверка окончательной локальной сборки в Chrome при удалённых URL.canParse, Array.at и String.replaceAll: основная серия «Чёрный клевер 2», AnimeVost, после рекламы воспроизводилась до 22 секунд, готовность 4, 1280×720, muted=false. Enter поставил на паузу; ошибок JavaScript не было. Это не полная эмуляция Chrome 84/телевизионных кодеков. Проверены точное сохранение anime_id/episode/dubbing_code при маршрутизации, доверенный Back, восстановление серии и регрессии четырёх других плееров. Физический Philips пока не проверен.
