# Delivery control
- [x] Added Entregas da Casa to registration, daily counters/amounts and shared history without changing IndexedDB or official shortcuts; 10 tests passed, browser verified all three flows, legacy records, reload, deletion, zero value and expiration, desktop/mobile 320/390 checked; build OK, no deployment.
- [x] Daily allowance saved by local date, editable and independent from deliveries; totals include it exactly once.
- [x] Collapsed platform histories with today's counts/amounts and seven-day records grouped by local date; compact footer and credit.
- [x] Seven tests passed; browser verified allowance save/edit/reload, isolated dates, existing database upgrade, platform panels, deletion totals and mobile 320/390 widths; compilation OK; no deployment.
- [x] Local IndexedDB records, BRL validation, daily totals, confirmed individual deletion and seven-day expiration.
- [x] Mobile interface preserving official shortcuts and privacy notice.
- [x] Guarded offline PWA support, preserving manifest and icons. Offline reopening requires the published app and is not verifiable in worker-free preview; no deployment requested.
- [x] Five rule/routing tests passed; preview registration, reload persistence, confirmed deletion, offline-in-open-app registration and expiration verified; build log OK; no deployment.