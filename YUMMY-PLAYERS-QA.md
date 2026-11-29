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
